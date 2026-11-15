import { AxiosError } from 'axios';

import { Column, Issue, Project } from 'types';

export const COLUMN_NAME_MAX_LENGTH = 30;

/** Trims and collapses internal whitespace (mirrors the server). */
export const normalizeColumnName = (name: string) =>
  name.trim().replace(/\s+/g, ' ');

/** The value stored in Issue.status for issues in a column. */
export const toIssueStatus = (columnName: string) => columnName.toLowerCase();

/**
 * Client-side validation for a new or renamed column. Returns an error
 * message, or null if the name is valid. `excludeColumnId` is the column
 * being renamed, so keeping (or re-casing) its own name is allowed.
 */
export const validateColumnName = (
  rawName: string,
  columns: Pick<Column, '_id' | 'name'>[],
  excludeColumnId?: string
): string | null => {
  const name = normalizeColumnName(rawName);
  if (name.length === 0) {
    return 'Column name is required';
  }
  if (name.length > COLUMN_NAME_MAX_LENGTH) {
    return `Column name must be ${COLUMN_NAME_MAX_LENGTH} characters or fewer`;
  }
  const duplicate = columns.some(
    (column) =>
      column._id !== excludeColumnId &&
      column.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    return `A column named "${name}" already exists`;
  }
  return null;
};

/** Returns a copy of `items` with the element at `from` moved to `to`. */
export const moveItem = <T>(items: T[], from: number, to: number): T[] => {
  const copied = [...items];
  const [moved] = copied.splice(from, 1);
  copied.splice(to, 0, moved);
  return copied;
};

/** Reorders `columns` to match `columnIds`. Unknown IDs are ignored. */
export const reorderColumnsById = <T extends { _id: string }>(
  columns: T[],
  columnIds: string[]
): T[] =>
  columnIds
    .map((id) => columns.find((column) => column._id === id))
    .filter((column): column is T => Boolean(column));

/**
 * Moves an issue from one column/index to another and updates its status
 * label. Returns new column objects (does not mutate the input).
 */
export const moveIssue = (
  columns: Column[],
  sourceColumnId: string,
  sourceIndex: number,
  destinationColumnId: string,
  destinationIndex: number
): Column[] => {
  const source = columns.find((column) => column._id === sourceColumnId);
  const destination = columns.find(
    (column) => column._id === destinationColumnId
  );
  if (!source || !destination || !source.issues[sourceIndex]) {
    return columns;
  }

  const movedIssue: Issue = {
    ...source.issues[sourceIndex],
    status: toIssueStatus(destination.name),
  };

  if (source._id === destination._id) {
    const issues = [...source.issues];
    issues.splice(sourceIndex, 1);
    issues.splice(destinationIndex, 0, movedIssue);
    return columns.map((column) =>
      column._id === source._id ? { ...column, issues } : column
    );
  }

  const sourceIssues = [...source.issues];
  sourceIssues.splice(sourceIndex, 1);
  const destinationIssues = [...destination.issues];
  destinationIssues.splice(destinationIndex, 0, movedIssue);

  return columns.map((column) => {
    if (column._id === source._id) return { ...column, issues: sourceIssues };
    if (column._id === destination._id) {
      return { ...column, issues: destinationIssues };
    }
    return column;
  });
};

export const getAllIssues = <T>(project: Pick<Project<T>, 'columns'>): T[] =>
  project.columns.flatMap((column) => column.issues);

export const getIssueCounts = (project: Pick<Project, 'columns'>) => ({
  total: project.columns.reduce((sum, col) => sum + col.issues.length, 0),
  completed: project.columns
    .filter((column) => column.isDoneColumn)
    .reduce((sum, col) => sum + col.issues.length, 0),
});

const ORIGINAL_STATUS_COLORS = ['#D0BFFF', '#9775FA', '#7048E8', '#5F3DC4'];
const EXTENDED_STATUS_COLORS = [
  '#E5DBFF',
  '#D0BFFF',
  '#B197FC',
  '#9775FA',
  '#845EF7',
  '#7950F2',
  '#7048E8',
  '#6741D9',
  '#5F3DC4',
];

/** Chart colours per column; keeps the original palette for <= 4 columns. */
export const getColumnColors = (count: number) => {
  if (count <= ORIGINAL_STATUS_COLORS.length) {
    return ORIGINAL_STATUS_COLORS.slice(0, count);
  }
  return Array.from(
    { length: count },
    (_, i) => EXTENDED_STATUS_COLORS[i % EXTENDED_STATUS_COLORS.length]
  );
};

/** Extracts a readable message from an API error. */
export const getApiErrorMessage = (err: unknown, fallback: string) => {
  const data = (err as AxiosError<{
    message?: string;
    issues?: { message?: string }[];
  }>)?.response?.data;
  return data?.message || data?.issues?.[0]?.message || fallback;
};
