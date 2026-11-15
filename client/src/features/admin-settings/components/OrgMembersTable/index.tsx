import { Badge, Table } from '@mantine/core';
import dayjs from 'dayjs';
import React from 'react';

import SortableTh from 'components/SortableTh';
import { useSortableData } from 'hooks/useSortableData';
import { User } from 'types';
import { memberSortAccessors } from 'utils/sortAccessors';

import ActionsBtn from './ActionsBtn';
import styles from './OrgMembersTable.module.css';

type OrgMembersTableProps = {
  members: User<string>[];
  user: User;
  orgId: string;
};

function OrgMembersTable({ members, user, orgId }: OrgMembersTableProps) {
  const { sortedItems, requestSort, getSortDirection } = useSortableData(
    members,
    memberSortAccessors,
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
            <th className={styles.action}>&nbsp;</th>
            <SortableTh
              sorted={getSortDirection('name')}
              onSort={() => requestSort('name')}
            >
              NAME
            </SortableTh>
            <SortableTh
              sorted={getSortDirection('position')}
              onSort={() => requestSort('position')}
            >
              POSITION
            </SortableTh>
            <SortableTh
              sorted={getSortDirection('role')}
              onSort={() => requestSort('role')}
            >
              ROLE
            </SortableTh>
            <SortableTh
              sorted={getSortDirection('memberSince')}
              onSort={() => requestSort('memberSince')}
            >
              MEMBER SINCE
            </SortableTh>
          </tr>
        </thead>
        <tbody>
          {sortedItems.map((member) => (
            <tr key={member._id}>
              <td>
                {member._id !== user._id && (
                  <ActionsBtn member={member} orgId={orgId} />
                )}
              </td>
              <td>{`${member.firstName} ${member.lastName}`}</td>
              <td>{member.position}</td>
              <td>
                <Badge color="violet.7" size="lg">
                  {member.role}
                </Badge>
              </td>
              <td>{dayjs(member.createdAt).format('DD MMM YYYY')}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export default OrgMembersTable;
