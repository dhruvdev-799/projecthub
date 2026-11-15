import { useDebouncedValue } from '@mantine/hooks';
import React, { useLayoutEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, Search } from 'tabler-icons-react';

import EmptyState from 'components/EmptyState';
import IssueTable from 'components/IssueTable';
import TableSearch from 'components/TableSearch';
import { useUser } from 'hooks/useUser';
import { Project } from 'types';
import { getAllIssues } from 'utils/columns';
import { IssueRow, matchesTitle } from 'utils/issueSort';

type AssignedTableProps = {
  project: Project;
};

/** Issues in this project assigned to the current user. */
function AssignedTable({ project }: AssignedTableProps) {
  const { user } = useUser();
  const navigate = useNavigate();
  const [titleFilter, setTitleFilter] = useState('');
  const [debouncedTitleFilter] = useDebouncedValue(titleFilter, 250);

  useLayoutEffect(() => {
    setTitleFilter('');
  }, [project._id]);

  const assignedIssues = useMemo<IssueRow[]>(
    () => getAllIssues(project).filter((issue) => issue.assignee === user._id),
    [project, user._id]
  );

  // Filtering happens first; the table then sorts the filtered rows
  const filteredIssues = useMemo(
    () =>
      assignedIssues.filter((issue) =>
        matchesTitle(issue, debouncedTitleFilter)
      ),
    [assignedIssues, debouncedTitleFilter]
  );

  const columnsByProject = useMemo(
    () => ({ [project._id]: project.columns }),
    [project._id, project.columns]
  );

  return (
    <>
      <TableSearch
        mx={12}
        mt={12}
        mb={8}
        label="Filter assigned issues by title"
        placeholder="Filter by title"
        value={titleFilter}
        onChange={setTitleFilter}
        disabled={assignedIssues.length === 0}
      />
      <IssueTable
        label={`Issues assigned to you in ${project.name}`}
        issues={filteredIssues}
        columnsByProject={columnsByProject}
        members={project.members}
        fields={['title', 'status', 'priority', 'dueDate', 'createdAt']}
        defaultSort={{ key: 'status', direction: 'asc' }}
        onOpenIssue={(issue) =>
          navigate(`/projects/${project._id}?selectedIssue=${issue._id}`)
        }
        maxHeight={300}
        emptyState={
          assignedIssues.length === 0 ? (
            <EmptyState
              compact
              icon={<ClipboardCheck size={24} />}
              title="No issues assigned to you"
              description="Issues you're assigned to in this project will appear here."
            />
          ) : (
            <EmptyState
              compact
              icon={<Search size={24} />}
              title="No assigned issues match your filter"
            />
          )
        }
      />
    </>
  );
}

export default AssignedTable;
