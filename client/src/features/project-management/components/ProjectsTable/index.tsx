import { Anchor, Avatar, Badge, Table, Tooltip } from '@mantine/core';
import React from 'react';
import { Link } from 'react-router-dom';

import SortableTh from 'components/SortableTh';
import { useSortableData } from 'hooks/useSortableData';
import { Project } from 'types';
import { getInitials } from 'utils/getInitials';
import { SortAccessor } from 'utils/sortItems';

import ActionsBtn from './ActionsBtn';
import styles from './ProjectsTable.module.css';

type ProjectsTableProps = {
  projects: Project[];
  orgId: string | undefined;
};

type ProjectSortKey = 'name' | 'category' | 'members';

const projectSortAccessors: Record<ProjectSortKey, SortAccessor<Project>> = {
  name: (project) => project.name,
  category: (project) => project.category,
  members: (project) => project.members.length,
};

function ProjectsTable({ projects, orgId }: ProjectsTableProps) {
  const { sortedItems, requestSort, getSortDirection } = useSortableData(
    projects,
    projectSortAccessors,
    { key: 'name', direction: 'asc' }
  );

  return (
    <div className={styles.container}>
      <Table
        withBorder
        className={styles.table}
        verticalSpacing="md"
        horizontalSpacing={20}
      >
        <thead>
          <tr>
            <th className={styles['action-column']}>&nbsp;</th>
            <SortableTh
              className={styles['name-column']}
              sorted={getSortDirection('name')}
              onSort={() => requestSort('name')}
            >
              NAME
            </SortableTh>
            <SortableTh
              sorted={getSortDirection('category')}
              onSort={() => requestSort('category')}
            >
              CATEGORY
            </SortableTh>
            <SortableTh
              sorted={getSortDirection('members')}
              onSort={() => requestSort('members')}
            >
              MEMBERS
            </SortableTh>
          </tr>
        </thead>
        <tbody>
          {sortedItems.map((project) => (
            <tr key={project._id}>
              <td>
                <ActionsBtn project={project} orgId={orgId} />
              </td>
              <td>
                <Anchor
                  component={Link}
                  to={`/projects/${project._id}`}
                  color="dark.4"
                  size={16}
                  weight={600}
                >
                  {project.name}
                </Anchor>
              </td>
              <td>
                <Badge color="violet.7" size="lg">
                  {project.category}
                </Badge>
              </td>
              <td>
                <Avatar.Group spacing="xs">
                  {project.members.map((member) => (
                    <Tooltip
                      key={member._id}
                      label={`${member.firstName} ${member.lastName}`}
                      withArrow
                      position="bottom"
                      openDelay={300}
                    >
                      <Avatar color="violet.7" radius="xl">
                        {getInitials(member.firstName, member.lastName)}
                      </Avatar>
                    </Tooltip>
                  ))}
                </Avatar.Group>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export default ProjectsTable;
