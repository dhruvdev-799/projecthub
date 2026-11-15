import { Text } from '@mantine/core';
import React, { useMemo } from 'react';
import { Search, Ticket } from 'tabler-icons-react';

import EmptyState from 'components/EmptyState';
import IssueTable from 'components/IssueTable';
import { Issue, Project } from 'types';
import { IssueRow } from 'utils/issueSort';

type IssueListProps = {
  project: Project;
  // All project issues after the board's title/assignee filters
  issues: Issue[];
  totalIssues: number;
  onOpenIssue: (issue: IssueRow) => void;
};

/**
 * Sortable list view of a project's issues. It shares the board's filters
 * but only changes the display order; board positions are untouched.
 */
function IssueList({
  project,
  issues,
  totalIssues,
  onOpenIssue,
}: IssueListProps) {
  const columnsByProject = useMemo(
    () => ({ [project._id]: project.columns }),
    [project._id, project.columns]
  );

  return (
    <>
      <Text size="sm" color="dimmed" mb={6} aria-live="polite">
        {issues.length === totalIssues
          ? `${totalIssues} ${totalIssues === 1 ? 'issue' : 'issues'}`
          : `Showing ${issues.length} of ${totalIssues} issues`}
        {' · Click a column heading to sort'}
      </Text>
      <IssueTable
        label={`Issues in ${project.name}`}
        issues={issues}
        columnsByProject={columnsByProject}
        members={project.members}
        fields={[
          'title',
          'status',
          'priority',
          'assignee',
          'dueDate',
          'createdAt',
        ]}
        defaultSort={{ key: 'status', direction: 'asc' }}
        onOpenIssue={onOpenIssue}
        emptyState={
          totalIssues === 0 ? (
            <EmptyState
              icon={<Ticket size={28} />}
              title="This project has no issues yet"
              description="Use “New issue” to create the first one, or switch to the board and add issues to a column."
            />
          ) : (
            <EmptyState
              icon={<Search size={28} />}
              title="No issues match the current filters"
              description="Try a different title search or clear the assignee filter."
            />
          )
        }
      />
    </>
  );
}

export default IssueList;
