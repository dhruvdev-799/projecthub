import { MediaQuery, ScrollArea, Table, Text, TextInput } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import dayjs from 'dayjs';
import React, { useLayoutEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'tabler-icons-react';

import {
  HighPriorityIcon,
  LowPriorityIcon,
  MediumPriorityIcon,
} from 'assets/icons';
import SortableTh from 'components/SortableTh';
import { useSortableData } from 'hooks/useSortableData';
import { useUser } from 'hooks/useUser';
import { Issue, Project } from 'types';
import { capitalizeFirstLetter } from 'utils/capitalizeFirstLetter';
import { getAllIssues, toIssueStatus } from 'utils/columns';
import { PRIORITY_ORDER } from 'utils/sortAccessors';
import { rankBy, SortAccessor, toTimestamp } from 'utils/sortItems';

import styles from './AssignedTable.module.css';

type AssignedTableProps = {
  project: Project;
};

type IssueSortKey = 'status' | 'title' | 'priority' | 'createdAt';

const priorityIcons: Record<Issue['priority'], React.ReactNode> = {
  low: <LowPriorityIcon />,
  medium: <MediumPriorityIcon />,
  high: <HighPriorityIcon />,
};

const priorityRank = rankBy(PRIORITY_ORDER);

const filterAssignedIssues = (project: Project, userId: string) =>
  getAllIssues(project).filter((issue) => issue.assignee === userId);

function AssignedTable({ project }: AssignedTableProps) {
  const { user } = useUser();
  const navigate = useNavigate();
  const [titleFilter, setTitleFilter] = useState('');
  const [debouncedTitleFilter] = useDebouncedValue(titleFilter, 250);

  useLayoutEffect(() => {
    setTitleFilter('');
  }, [project._id]);

  const handleRowClick = (issueId: string) => {
    navigate(`/projects/${project._id}?selectedIssue=${issueId}`);
  };

  const assignedIssues = useMemo(
    () => filterAssignedIssues(project, user._id),
    [project, user._id]
  );

  // Existing filters are applied first; sorting runs on the filtered rows
  const filteredIssues = useMemo(() => {
    const query = debouncedTitleFilter.trim().toLowerCase();
    if (!query) return assignedIssues;
    return assignedIssues.filter((issue) =>
      issue.title.toLowerCase().includes(query)
    );
  }, [assignedIssues, debouncedTitleFilter]);

  // Status sorts by board column order rather than alphabetically
  const accessors = useMemo<Record<IssueSortKey, SortAccessor<Issue>>>(() => {
    const columnOrder = project.columns.map((column) =>
      toIssueStatus(column.name)
    );
    return {
      status: (issue) => {
        const index = columnOrder.indexOf(issue.status);
        return index === -1 ? undefined : index;
      },
      title: (issue) => issue.title,
      priority: (issue) => priorityRank(issue.priority),
      createdAt: (issue) => toTimestamp(issue.createdAt),
    };
  }, [project.columns]);

  const { sortedItems, requestSort, getSortDirection } = useSortableData(
    filteredIssues,
    accessors,
    { key: 'status', direction: 'asc' }
  );

  return (
    <>
      <TextInput
        mx={12}
        mt={12}
        placeholder="Filter by title"
        aria-label="Filter assigned issues by title"
        icon={<Search size={16} color="#373A40" />}
        value={titleFilter}
        onChange={(e) => setTitleFilter(e.target.value)}
        disabled={assignedIssues.length === 0}
      />
      <ScrollArea h={300} px={12} pb={12} mt={8}>
        <Table highlightOnHover className={styles.table}>
          <thead>
            <tr>
              <MediaQuery smallerThan={360} styles={{ display: 'none' }}>
                <SortableTh
                  sorted={getSortDirection('status')}
                  onSort={() => requestSort('status')}
                >
                  Status
                </SortableTh>
              </MediaQuery>
              <SortableTh
                className={styles['title-header']}
                sorted={getSortDirection('title')}
                onSort={() => requestSort('title')}
              >
                Title
              </SortableTh>
              <SortableTh
                sorted={getSortDirection('priority')}
                onSort={() => requestSort('priority')}
              >
                Priority
              </SortableTh>
              <MediaQuery smallerThan={500} styles={{ display: 'none' }}>
                <SortableTh
                  sorted={getSortDirection('createdAt')}
                  onSort={() => requestSort('createdAt')}
                >
                  Created
                </SortableTh>
              </MediaQuery>
            </tr>
          </thead>
          <tbody>
            {sortedItems.map((issue) => (
              <tr key={issue._id} onClick={() => handleRowClick(issue._id)}>
                <MediaQuery smallerThan={360} styles={{ display: 'none' }}>
                  <td className={styles.status}>{issue.status}</td>
                </MediaQuery>
                <td className={styles.title}>{issue.title}</td>
                <td>
                  <span className={styles.priority}>
                    {priorityIcons[issue.priority]}
                    {capitalizeFirstLetter(issue.priority)}
                  </span>
                </td>
                <MediaQuery smallerThan={500} styles={{ display: 'none' }}>
                  <td className={styles.date}>
                    {dayjs(issue.createdAt).format('DD MMM YYYY')}
                  </td>
                </MediaQuery>
              </tr>
            ))}
          </tbody>
        </Table>
        {assignedIssues.length === 0 && (
          <Text align="center" size={14} weight={600} color="dark.3" pt={10}>
            No issues assigned to you
          </Text>
        )}
        {assignedIssues.length > 0 && filteredIssues.length === 0 && (
          <Text align="center" size={14} weight={600} color="dark.3" pt={10}>
            No assigned issues match your filter
          </Text>
        )}
      </ScrollArea>
    </>
  );
}

export default AssignedTable;
