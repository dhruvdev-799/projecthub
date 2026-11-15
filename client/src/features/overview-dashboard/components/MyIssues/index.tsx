import { Checkbox, Group } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, Search } from 'tabler-icons-react';

import EmptyState from 'components/EmptyState';
import IssueTable from 'components/IssueTable';
import TableSearch from 'components/TableSearch';
import { Project, User } from 'types';
import { matchesTitle } from 'utils/issueSort';
import { getAssignedIssues } from 'utils/projectStats';

type MyIssuesProps = {
  projects: Project[];
  userId: string;
};

/** Issues assigned to the current user across all their projects. */
function MyIssues({ projects, userId }: MyIssuesProps) {
  const navigate = useNavigate();
  const [titleFilter, setTitleFilter] = useState('');
  const [debouncedTitleFilter] = useDebouncedValue(titleFilter, 250);
  const [includeCompleted, setIncludeCompleted] = useState(false);

  const assignedIssues = useMemo(
    () => getAssignedIssues(projects, userId, includeCompleted),
    [projects, userId, includeCompleted]
  );

  const filteredIssues = useMemo(
    () =>
      assignedIssues.filter((issue) =>
        matchesTitle(issue, debouncedTitleFilter)
      ),
    [assignedIssues, debouncedTitleFilter]
  );

  const columnsByProject = useMemo(
    () =>
      Object.fromEntries(
        projects.map((project) => [project._id, project.columns])
      ),
    [projects]
  );

  const members = useMemo(() => {
    const byId = new Map<string, User<string>>();
    projects.forEach((project) =>
      project.members.forEach((member) => byId.set(member._id, member))
    );
    return Array.from(byId.values());
  }, [projects]);

  return (
    <>
      <Group spacing="md" px={12} pt={12} pb={8}>
        <TableSearch
          label="Filter your issues by title"
          placeholder="Filter by title"
          value={titleFilter}
          onChange={setTitleFilter}
          w={280}
        />
        <Checkbox
          label="Include completed"
          checked={includeCompleted}
          onChange={(e) => setIncludeCompleted(e.currentTarget.checked)}
        />
      </Group>
      <IssueTable
        label="Issues assigned to you"
        issues={filteredIssues}
        columnsByProject={columnsByProject}
        members={members}
        fields={['title', 'project', 'status', 'priority', 'dueDate']}
        // Most urgent first; issues without a due date go last
        defaultSort={{ key: 'dueDate', direction: 'asc' }}
        onOpenIssue={(issue) =>
          navigate(`/projects/${issue.project}?selectedIssue=${issue._id}`)
        }
        maxHeight={360}
        emptyState={
          assignedIssues.length === 0 ? (
            <EmptyState
              compact
              icon={<ClipboardCheck size={24} />}
              title={
                includeCompleted
                  ? 'No issues are assigned to you'
                  : 'You have no open issues'
              }
              description="When someone assigns you an issue on a project board, it appears here."
            />
          ) : (
            <EmptyState
              compact
              icon={<Search size={24} />}
              title="No issues match your filter"
            />
          )
        }
      />
    </>
  );
}

export default MyIssues;
