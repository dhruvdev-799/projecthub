import { Column, Issue, User } from 'types';

import { toIssueStatus } from './columns';
import { PRIORITY_ORDER } from './sortAccessors';
import { rankBy, SortAccessor, toTimestamp } from './sortItems';

export type IssueSortKey =
  | 'status'
  | 'title'
  | 'priority'
  | 'dueDate'
  | 'createdAt'
  | 'assignee'
  | 'project';

/** An issue plus the name of its project (for cross-project tables). */
export type IssueRow = Issue & { projectName?: string };

/** Board columns of each project, keyed by project ID. */
export type ColumnsByProject = Record<string, Pick<Column, 'name'>[]>;

const priorityRank = rankBy(PRIORITY_ORDER);

/** Position of the issue's status in its project's board column order. */
export const getStatusRank = (
  issue: Pick<Issue, 'project' | 'status'>,
  columnsByProject: ColumnsByProject
) => {
  const columns = columnsByProject[issue.project] ?? [];
  const index = columns.findIndex(
    (column) => toIssueStatus(column.name) === issue.status
  );
  return index === -1 ? undefined : index;
};

export const getMemberName = (
  memberId: string | undefined,
  members: Pick<User<string>, '_id' | 'firstName' | 'lastName'>[]
) => {
  if (!memberId) return undefined;
  const member = members.find((m) => m._id === memberId);
  return member ? `${member.firstName} ${member.lastName}` : undefined;
};

/**
 * Sort accessors shared by every issue table:
 * - status: board column order of the issue's project
 * - priority: low < medium < high (the Issue priority enum)
 * - dueDate / createdAt: chronological; missing due dates sort last
 * - assignee: by name; unassigned sorts last
 */
export const createIssueSortAccessors = (
  columnsByProject: ColumnsByProject,
  members: Pick<User<string>, '_id' | 'firstName' | 'lastName'>[]
): Record<IssueSortKey, SortAccessor<IssueRow>> => ({
  status: (issue) => getStatusRank(issue, columnsByProject),
  title: (issue) => issue.title,
  priority: (issue) => priorityRank(issue.priority),
  dueDate: (issue) => toTimestamp(issue.dueDate),
  createdAt: (issue) => toTimestamp(issue.createdAt),
  assignee: (issue) => getMemberName(issue.assignee, members),
  project: (issue) => issue.projectName,
});

/** Case-insensitive title search used by issue tables and the board. */
export const matchesTitle = (issue: Pick<Issue, 'title'>, query: string) => {
  const normalized = query.trim().toLowerCase();
  return normalized === '' || issue.title.toLowerCase().includes(normalized);
};
