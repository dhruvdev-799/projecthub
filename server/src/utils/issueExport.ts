import { Types } from 'mongoose';

import { toCsv } from './csv';

type ExportUser = { _id: Types.ObjectId; firstName: string; lastName: string };

type ExportIssue = {
  _id: Types.ObjectId;
  title: string;
  description?: string;
  type: string;
  priority: string;
  assignee?: Types.ObjectId;
  reporter: Types.ObjectId;
  dueDate?: Date;
  completedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
  importSource?: { system?: string; key?: string };
};

type ExportColumn = {
  _id: Types.ObjectId;
  name: string;
  isDoneColumn: boolean;
  issues: Types.ObjectId[];
};

export type ExportRow = {
  id: string;
  title: string;
  description: string;
  type: string;
  priority: string;
  status: string;
  statusOrder: number;
  boardPosition: number;
  completed: boolean;
  assignee: string;
  reporter: string;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string;
  comments: number;
  attachments: number;
  externalKey: string;
};

export const EXPORT_COLUMNS: { key: keyof ExportRow; header: string }[] = [
  { key: 'id', header: 'Issue ID' },
  { key: 'title', header: 'Title' },
  { key: 'description', header: 'Description' },
  { key: 'type', header: 'Type' },
  { key: 'priority', header: 'Priority' },
  { key: 'status', header: 'Status' },
  { key: 'statusOrder', header: 'Status Order' },
  { key: 'boardPosition', header: 'Board Position' },
  { key: 'completed', header: 'Completed' },
  { key: 'assignee', header: 'Assignee' },
  { key: 'reporter', header: 'Reporter' },
  { key: 'dueDate', header: 'Due Date' },
  { key: 'createdAt', header: 'Created' },
  { key: 'updatedAt', header: 'Updated' },
  { key: 'completedAt', header: 'Completed At' },
  { key: 'comments', header: 'Comments' },
  { key: 'attachments', header: 'Attachments' },
  { key: 'externalKey', header: 'External Key' },
];

const iso = (date?: Date) => (date ? new Date(date).toISOString() : '');

/**
 * Builds export rows in board order (column order, then position within
 * the column). Status is the column name, so custom columns are preserved.
 */
export const buildExportRows = ({
  columns,
  issues,
  users,
  commentCounts,
  attachmentCounts,
}: {
  columns: ExportColumn[];
  issues: ExportIssue[];
  users: ExportUser[];
  commentCounts: Map<string, number>;
  attachmentCounts: Map<string, number>;
}): ExportRow[] => {
  const issueById = new Map(
    issues.map((issue) => [issue._id.toString(), issue])
  );
  const nameById = new Map(
    users.map((user) => [
      user._id.toString(),
      `${user.firstName} ${user.lastName}`,
    ])
  );

  return columns.flatMap((column, columnIndex) =>
    column.issues
      .map((issueId) => issueById.get(issueId.toString()))
      .filter((issue): issue is ExportIssue => Boolean(issue))
      .map((issue, position) => {
        const id = issue._id.toString();
        return {
          id,
          title: issue.title,
          description: issue.description ?? '',
          type: issue.type,
          priority: issue.priority,
          status: column.name,
          statusOrder: columnIndex + 1,
          boardPosition: position + 1,
          completed: column.isDoneColumn,
          assignee: issue.assignee
            ? nameById.get(issue.assignee.toString()) ?? ''
            : '',
          reporter: nameById.get(issue.reporter.toString()) ?? '',
          dueDate: iso(issue.dueDate),
          createdAt: iso(issue.createdAt),
          updatedAt: iso(issue.updatedAt),
          completedAt: iso(issue.completedAt),
          comments: commentCounts.get(id) ?? 0,
          attachments: attachmentCounts.get(id) ?? 0,
          externalKey: issue.importSource?.key ?? '',
        };
      })
  );
};

export const toCsvExport = (rows: ExportRow[]) =>
  toCsv([
    EXPORT_COLUMNS.map((column) => column.header),
    ...rows.map((row) =>
      EXPORT_COLUMNS.map((column) => {
        const value = row[column.key];
        if (typeof value !== 'boolean') return value;
        return value ? 'Yes' : 'No';
      })
    ),
  ]);

/** Safe download file name, e.g. projecthub-my-project-issues-2026-11-23.csv */
export const exportFileName = (
  projectName: string,
  extension: string,
  date = new Date()
) => {
  const slug =
    projectName
      .toLowerCase()
      .normalize('NFKD')
      // Drop accents left as separate combining marks (é -> e)
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'project';
  return `projecthub-${slug}-issues-${date
    .toISOString()
    .slice(0, 10)}.${extension}`;
};
