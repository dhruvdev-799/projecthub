import { Avatar, Badge, Group, Table, Text } from '@mantine/core';
import React, { useMemo } from 'react';

import {
  BugIcon,
  HighPriorityIcon,
  LowPriorityIcon,
  MediumPriorityIcon,
  StoryIcon,
  TaskIcon,
} from 'assets/icons';
import DueDateLabel from 'components/DueDateLabel';
import SortableTh from 'components/SortableTh';
import { SortState, useSortableData } from 'hooks/useSortableData';
import { Issue, User } from 'types';
import { capitalizeFirstLetter } from 'utils/capitalizeFirstLetter';
import { toIssueStatus } from 'utils/columns';
import { formatDate } from 'utils/dueDate';
import { getInitials } from 'utils/getInitials';
import {
  ColumnsByProject,
  createIssueSortAccessors,
  IssueRow,
  IssueSortKey,
} from 'utils/issueSort';

import styles from './IssueTable.module.css';

const FIELD_LABELS: Record<IssueSortKey, string> = {
  title: 'Title',
  project: 'Project',
  status: 'Status',
  priority: 'Priority',
  assignee: 'Assignee',
  dueDate: 'Due date',
  createdAt: 'Created',
};

const priorityIcons: Record<Issue['priority'], React.ReactNode> = {
  low: <LowPriorityIcon />,
  medium: <MediumPriorityIcon />,
  high: <HighPriorityIcon />,
};

const typeIcons: Record<Issue['type'], React.ReactNode> = {
  task: <TaskIcon />,
  story: <StoryIcon />,
  bug: <BugIcon />,
};

type IssueTableProps = {
  // Issues after any search/filter; the table only changes their order
  issues: IssueRow[];
  columnsByProject: ColumnsByProject;
  members: User<string>[];
  // Columns to show, in order
  fields: IssueSortKey[];
  defaultSort: SortState<IssueSortKey>;
  onOpenIssue: (issue: IssueRow) => void;
  // Accessible name for the table
  label: string;
  emptyState: React.ReactNode;
  maxHeight?: number;
};

/**
 * Sortable issue table shared by every issue view. Sorting is purely a view
 * concern: it never changes stored issue order or board positions.
 */
function IssueTable({
  issues,
  columnsByProject,
  members,
  fields,
  defaultSort,
  onOpenIssue,
  label,
  emptyState,
  maxHeight,
}: IssueTableProps) {
  const accessors = useMemo(
    () => createIssueSortAccessors(columnsByProject, members),
    [columnsByProject, members]
  );

  const { sortedItems, requestSort, getSortDirection } = useSortableData(
    issues,
    accessors,
    defaultSort
  );

  const getColumnName = (issue: IssueRow) =>
    columnsByProject[issue.project]?.find(
      (column) => toIssueStatus(column.name) === issue.status
    )?.name ?? issue.status;

  const renderCell = (issue: IssueRow, field: IssueSortKey) => {
    switch (field) {
      case 'title':
        return (
          <td key={field} className={styles.title}>
            <Group noWrap spacing={8}>
              <span className={styles.icon} aria-hidden="true">
                {typeIcons[issue.type]}
              </span>
              <button
                type="button"
                className={styles['title-button']}
                title={issue.title}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenIssue(issue);
                }}
              >
                {issue.title}
              </button>
            </Group>
          </td>
        );
      case 'project':
        return (
          <td key={field} className={styles.muted}>
            {issue.projectName}
          </td>
        );
      case 'status':
        return (
          <td key={field}>
            <Badge
              variant="light"
              color={issue.completedAt ? 'green' : 'gray'}
              radius="sm"
              className={styles.status}
            >
              {getColumnName(issue)}
            </Badge>
          </td>
        );
      case 'priority':
        return (
          <td key={field}>
            <span className={styles.priority}>
              {priorityIcons[issue.priority]}
              {capitalizeFirstLetter(issue.priority)}
            </span>
          </td>
        );
      case 'assignee': {
        const member = members.find((m) => m._id === issue.assignee);
        return (
          <td key={field}>
            {member ? (
              <Group noWrap spacing={6}>
                <Avatar size={24} radius="xl" color="violet.7">
                  {getInitials(member.firstName, member.lastName)}
                </Avatar>
                <Text size="sm">{`${member.firstName} ${member.lastName}`}</Text>
              </Group>
            ) : (
              <Text size="sm" color="dimmed">
                Unassigned
              </Text>
            )}
          </td>
        );
      }
      case 'dueDate':
        return (
          <td key={field}>
            <DueDateLabel
              dueDate={issue.dueDate}
              isCompleted={Boolean(issue.completedAt)}
            />
          </td>
        );
      case 'createdAt':
        return (
          <td key={field} className={styles.muted}>
            {formatDate(issue.createdAt)}
          </td>
        );
      default:
        return null;
    }
  };

  if (issues.length === 0) {
    return <div className={styles.empty}>{emptyState}</div>;
  }

  return (
    <div className={styles.scroll} style={{ maxHeight }}>
      <Table
        highlightOnHover
        verticalSpacing="xs"
        className={styles.table}
        aria-label={label}
      >
        <thead>
          <tr>
            {fields.map((field) => (
              <SortableTh
                key={field}
                className={
                  field === 'title' ? styles['title-header'] : undefined
                }
                sorted={getSortDirection(field)}
                onSort={() => requestSort(field)}
              >
                {FIELD_LABELS[field]}
              </SortableTh>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedItems.map((issue) => (
            <tr
              key={issue._id}
              className={styles.row}
              onClick={() => onOpenIssue(issue)}
            >
              {fields.map((field) => renderCell(issue, field))}
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export default IssueTable;
