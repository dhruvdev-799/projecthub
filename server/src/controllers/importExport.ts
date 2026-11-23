import { randomUUID } from 'crypto';

import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';

import Attachment from 'models/attachments';
import Comment from 'models/comments';
import Issue from 'models/issues';
import ProjectHistory, { History } from 'models/projectHistory';
import Project from 'models/projects';
import User from 'models/users';
import {
  getProjectForManager,
  getProjectForMember,
  getRequestUser,
} from 'utils/access';
import { ensureColumns, toIssueStatus } from 'utils/columns';
import { CsvParseError, parseCsv } from 'utils/csv';
import { HttpError } from 'utils/httpError';
import {
  buildExportRows,
  EXPORT_COLUMNS,
  exportFileName,
  toCsvExport,
} from 'utils/issueExport';
import {
  describeUnmapped,
  FieldMapping,
  IMPORT_TARGETS,
  MAX_IMPORT_ROWS,
  StatusMapping,
  suggestMapping,
  suggestStatusMapping,
  TARGET_LABELS,
  validateRows,
} from 'utils/jiraImport';

const loadProject = async (projectId: string) => {
  await ensureColumns([projectId]);
  const project = await Project.findById(projectId)
    .select('name members columns')
    .lean();
  if (!project) throw new HttpError(404, 'Project not found');
  return project;
};

const countBy = async (
  model: typeof Comment | typeof Attachment,
  issueIds: Types.ObjectId[]
) => {
  const counts = await model.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { issue: { $in: issueIds } } },
    { $group: { _id: '$issue', count: { $sum: 1 } } },
  ]);
  return new Map(counts.map((c) => [c._id.toString(), c.count]));
};

// GET /api/projects/:projectId/export?format=csv|json
const exportIssues = async (
  req: Request<{ projectId: string }>,
  res: Response
) => {
  const user = getRequestUser(req);
  const format = req.query.format === 'json' ? 'json' : 'csv';
  if (req.query.format && !['csv', 'json'].includes(String(req.query.format))) {
    throw new HttpError(400, 'Format must be csv or json');
  }

  // Only members can export, and only this project's issues are included
  await getProjectForMember(req.params.projectId, user);
  const project = await loadProject(req.params.projectId);

  const issueIds = project.columns.flatMap((column) => column.issues);
  const [issues, users, commentCounts, attachmentCounts] = await Promise.all([
    Issue.find({ _id: { $in: issueIds }, project: project._id }).lean(),
    User.find({ _id: { $in: project.members } })
      .select('firstName lastName')
      .lean(),
    countBy(Comment, issueIds),
    countBy(Attachment, issueIds),
  ]);

  const rows = buildExportRows({
    columns: project.columns,
    issues,
    users,
    commentCounts,
    attachmentCounts,
  });

  const fileName = exportFileName(project.name, format);
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('X-Issue-Count', String(rows.length));
  res.setHeader('Cache-Control', 'private, no-store');

  if (format === 'json') {
    return res.json({
      project: {
        id: project._id,
        name: project.name,
        exportedAt: new Date().toISOString(),
        columns: project.columns.map((column, index) => ({
          name: column.name,
          order: index + 1,
          isDoneColumn: column.isDoneColumn,
        })),
      },
      fields: EXPORT_COLUMNS.map((column) => column.key),
      issues: rows,
    });
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  // BOM so spreadsheet apps detect UTF-8
  return res.send(`\uFEFF${toCsvExport(rows)}`);
};

const mappingSchema = z.record(
  z.enum(IMPORT_TARGETS),
  z.number().int().min(0).nullable()
);
const statusMappingSchema = z.record(z.string(), z.string().nullable());
const optionsSchema = z.object({
  appendUnmappedToDescription: z.boolean().default(false),
});

const parseJsonField = <T>(
  value: unknown,
  schema: z.ZodType<T>,
  name: string
): T | undefined => {
  if (value === undefined || value === '') return undefined;
  try {
    const result = schema.safeParse(JSON.parse(String(value)));
    if (!result.success) throw new Error();
    return result.data;
  } catch {
    throw new HttpError(400, `Invalid ${name}`);
  }
};

const PREVIEW_ROW_LIMIT = 200;

// POST /api/projects/:projectId/import/jira  (multipart: file, mapping,
// statusMapping, options, dryRun)
const importJira = async (
  req: Request<
    { projectId: string },
    unknown,
    {
      mapping?: string;
      statusMapping?: string;
      options?: string;
      dryRun?: string;
    }
  >,
  res: Response
) => {
  const user = getRequestUser(req);
  // Importing modifies the project, so it is limited to managers
  await getProjectForManager(req.params.projectId, user);
  const project = await loadProject(req.params.projectId);

  const { file } = req;
  if (!file) throw new HttpError(400, 'Choose a Jira CSV file to import');
  if (!/\.csv$/i.test(file.originalname)) {
    throw new HttpError(415, 'The file must be a .csv export from Jira');
  }
  const text = file.buffer.toString('utf8');
  if (file.buffer.includes(0) || text.includes('�')) {
    throw new HttpError(415, 'The file is not a UTF-8 text CSV');
  }

  let table: string[][];
  try {
    table = parseCsv(text);
  } catch (err) {
    if (err instanceof CsvParseError) {
      throw new HttpError(400, `The CSV could not be read: ${err.message}`);
    }
    throw err;
  }
  if (table.length < 2) {
    throw new HttpError(
      400,
      'The CSV needs a header row and at least one issue'
    );
  }
  const headers = table[0].map((header) => header.trim());
  const rows = table.slice(1);
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new HttpError(
      400,
      `The file has ${rows.length} issues; at most ${MAX_IMPORT_ROWS} can be imported at once`
    );
  }

  const suggestedMapping = suggestMapping(headers);
  const mapping: FieldMapping = {
    ...suggestedMapping,
    ...(parseJsonField(req.body.mapping, mappingSchema, 'field mapping') ?? {}),
  };
  Object.entries(mapping).forEach(([target, index]) => {
    if (typeof index === 'number' && index >= headers.length) {
      throw new HttpError(
        400,
        `The mapping for ${target} refers to a missing column`
      );
    }
  });
  const options = optionsSchema.parse(
    parseJsonField(req.body.options, optionsSchema, 'import options') ?? {}
  );

  const columns = project.columns.map((column) => ({
    _id: column._id.toString(),
    name: column.name,
    isDoneColumn: column.isDoneColumn,
  }));

  const statusCounts = new Map<string, number>();
  if (typeof mapping.status === 'number') {
    rows.forEach((row) => {
      const status = (row[mapping.status as number] ?? '').trim();
      if (status) statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
    });
  }
  const suggestedStatus = suggestStatusMapping(
    Array.from(statusCounts.keys()),
    columns
  );
  const providedStatus =
    parseJsonField(
      req.body.statusMapping,
      statusMappingSchema,
      'status mapping'
    ) ?? {};
  const statusMapping: StatusMapping = { ...suggestedStatus };
  Object.keys(statusMapping).forEach((status) => {
    if (status in providedStatus) statusMapping[status] = providedStatus[status];
  });

  const members = await User.find({ _id: { $in: project.members } })
    .select('firstName lastName')
    .lean();
  const existingKeys = new Set(
    (
      await Issue.find({
        project: project._id,
        'importSource.keyLower': { $exists: true },
      })
        .select('importSource.keyLower')
        .lean()
    ).map((issue) => issue.importSource?.keyLower as string)
  );

  const validated = validateRows({
    headers,
    rows,
    mapping,
    statusMapping,
    columns,
    members: members.map((m) => ({
      _id: m._id.toString(),
      firstName: m.firstName,
      lastName: m.lastName,
    })),
    existingKeys,
    options,
  });
  const valid = validated.filter((row) => row.errors.length === 0);
  const invalid = validated.filter((row) => row.errors.length > 0);

  const mappingErrors: string[] = [];
  if (typeof mapping.title !== 'number') {
    mappingErrors.push(
      'Choose the column that contains the issue title (Summary)'
    );
  }

  const dryRun = req.body.dryRun !== 'false';
  if (dryRun) {
    return res.json({
      headers: headers.map((name, index) => ({
        index,
        name,
        sample:
          rows.find((row) => (row[index] ?? '').trim())?.[index]?.trim() ?? '',
      })),
      targets: IMPORT_TARGETS.map((target) => ({
        target,
        label: TARGET_LABELS[target],
        required: target === 'title',
      })),
      mapping,
      suggestedMapping,
      statuses: Array.from(statusCounts.entries()).map(([value, count]) => ({
        value,
        count,
        columnId: statusMapping[value] ?? null,
      })),
      columns: columns.map(({ _id, name }) => ({ _id, name })),
      unsupported: describeUnmapped(headers, mapping, options),
      mappingErrors,
      rows: validated.slice(0, PREVIEW_ROW_LIMIT),
      previewLimit: PREVIEW_ROW_LIMIT,
      summary: {
        total: validated.length,
        valid: valid.length,
        invalid: invalid.length,
        withWarnings: validated.filter((row) => row.warnings.length > 0).length,
      },
    });
  }

  if (mappingErrors.length > 0) throw new HttpError(400, mappingErrors[0]);
  if (valid.length === 0) {
    throw new HttpError(400, 'There are no valid issues to import');
  }

  const batchId = randomUUID();
  const importedAt = new Date();
  const expireAt = user.isDemo
    ? new Date(Date.now() + 1000 * 60 * 60 * 12.5)
    : undefined;
  const doneColumnIds = new Set(
    columns.filter((column) => column.isDoneColumn).map((column) => column._id)
  );
  const columnNameById = new Map(columns.map((c) => [c._id, c.name]));

  const docs = valid.map((row) => {
    const columnId = row.data.columnId as string;
    const createdAt = row.data.createdAt
      ? new Date(row.data.createdAt)
      : importedAt;
    return {
      _id: new Types.ObjectId(),
      project: project._id,
      title: row.data.title,
      description: row.data.description || undefined,
      type: row.data.type,
      priority: row.data.priority,
      status: toIssueStatus(columnNameById.get(columnId) as string),
      reporter: user._id,
      assignee: row.data.assigneeId
        ? new Types.ObjectId(row.data.assigneeId)
        : undefined,
      dueDate: row.data.dueDate ? new Date(row.data.dueDate) : undefined,
      completedAt: doneColumnIds.has(columnId) ? importedAt : undefined,
      createdAt,
      updatedAt: importedAt,
      expireAt,
      importSource: {
        system: 'jira' as const,
        key: row.data.externalKey ?? undefined,
        keyLower: row.data.externalKey?.toLowerCase(),
        batchId,
        importedAt,
      },
      columnId,
    };
  });

  const byColumn = new Map<string, Types.ObjectId[]>();
  docs.forEach((doc) => {
    byColumn.set(doc.columnId, [
      ...(byColumn.get(doc.columnId) ?? []),
      doc._id,
    ]);
  });

  try {
    // Mongoose keeps the explicit createdAt, so Jira created dates survive
    await Issue.insertMany(
      docs.map(({ columnId, ...doc }) => doc),
      { ordered: true }
    );
    await Promise.all(
      Array.from(byColumn.entries()).map(([columnId, ids]) =>
        Project.updateOne(
          { _id: project._id },
          { $push: { 'columns.$[col].issues': { $each: ids } } },
          { arrayFilters: [{ 'col._id': new Types.ObjectId(columnId) }] }
        )
      )
    );
  } catch (err) {
    // Recovery: remove everything from this batch so no partial import remains
    const ids = docs.map((doc) => doc._id);
    await Issue.deleteMany({ 'importSource.batchId': batchId });
    await Project.updateOne(
      { _id: project._id },
      { $pull: { 'columns.$[].issues': { $in: ids } } }
    );
    throw err;
  }

  const history: History[] = docs.map((doc) => ({
    issueId: doc._id,
    issueTitle: doc.title,
    user: user._id,
    mutation: 'create',
    date: importedAt,
    isDeleted: false,
  }));
  await ProjectHistory.updateOne(
    { projectId: project._id },
    { $push: { history: { $each: history.reverse(), $position: 0 } } }
  );

  return res.status(201).json({
    batchId,
    summary: {
      total: validated.length,
      imported: docs.length,
      rejected: invalid.length,
      withWarnings: valid.filter((row) => row.warnings.length > 0).length,
    },
    imported: valid.map((row, index) => ({
      rowNumber: row.rowNumber,
      title: row.data.title,
      issueId: docs[index]._id,
      column: row.data.columnName,
      warnings: row.warnings,
    })),
    rejected: invalid.map((row) => ({
      rowNumber: row.rowNumber,
      title: row.data.title,
      errors: row.errors,
    })),
  });
};

export default { exportIssues, importJira };
