import mongoose, { Types } from 'mongoose';

import Project, { IColumn } from 'models/projects';

export const COLUMN_NAME_MAX_LENGTH = 30;

const LEGACY_COLUMNS = [
  { name: 'To Do', field: 'todoIssues', isDoneColumn: false },
  { name: 'In Progress', field: 'inProgressIssues', isDoneColumn: false },
  { name: 'In Review', field: 'inReviewIssues', isDoneColumn: false },
  { name: 'Done', field: 'completedIssues', isDoneColumn: true },
] as const;

type LegacyProjectFields = {
  todoIssues?: Types.ObjectId[];
  inProgressIssues?: Types.ObjectId[];
  inReviewIssues?: Types.ObjectId[];
  completedIssues?: Types.ObjectId[];
};

/** Collapses internal whitespace and trims a user-supplied column name. */
export const normalizeColumnName = (name: string) =>
  name.trim().replace(/\s+/g, ' ');

/** The value stored in Issue.status for issues in a column. */
export const toIssueStatus = (columnName: string) =>
  columnName.toLowerCase();

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Case-insensitive exact-match regex for a column name. */
export const columnNameRegex = (name: string) =>
  new RegExp(`^${escapeRegExp(name)}$`, 'i');

export const isValidObjectId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);

/**
 * Builds board columns, either the defaults for a new project or from the
 * four legacy fixed-column arrays of an existing project.
 */
export const buildColumns = (legacy: LegacyProjectFields = {}): IColumn[] =>
  LEGACY_COLUMNS.map(({ name, field, isDoneColumn }) => ({
    _id: new mongoose.Types.ObjectId(),
    name,
    issues: legacy[field] ?? [],
    isDoneColumn,
  }));

const needsMigrationFilter = {
  $or: [{ columns: { $exists: false } }, { columns: { $size: 0 } }],
};

/**
 * Lazy, non-destructive migration: gives every project in `projectIds` that
 * has no `columns` yet a set of columns built from its legacy arrays. The
 * legacy arrays are left untouched. The update is conditional, so concurrent
 * requests cannot migrate the same project twice.
 */
export const ensureColumns = async (
  projectIds: (string | Types.ObjectId)[]
) => {
  if (projectIds.length === 0) return;

  const legacyProjects = await Project.find({
    _id: { $in: projectIds },
    ...needsMigrationFilter,
  })
    .select('todoIssues inProgressIssues inReviewIssues completedIssues')
    .lean<(LegacyProjectFields & { _id: Types.ObjectId })[]>();

  await Promise.all(
    legacyProjects.map((project) =>
      Project.updateOne(
        { _id: project._id, ...needsMigrationFilter },
        { $set: { columns: buildColumns(project) } }
      )
    )
  );
};
