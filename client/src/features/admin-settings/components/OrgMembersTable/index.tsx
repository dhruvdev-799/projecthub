import { Badge, Table, Text } from '@mantine/core';
import dayjs from 'dayjs';
import React, { useMemo, useState } from 'react';
import { Search } from 'tabler-icons-react';

import EmptyState from 'components/EmptyState';
import SortableTh from 'components/SortableTh';
import TableSearch from 'components/TableSearch';
import { useSortableData } from 'hooks/useSortableData';
import { User } from 'types';
import { filterMembers, memberSortAccessors } from 'utils/sortAccessors';

import ActionsBtn from './ActionsBtn';
import styles from './OrgMembersTable.module.css';

type OrgMembersTableProps = {
  members: User<string>[];
  user: User;
  orgId: string;
};

function OrgMembersTable({ members, user, orgId }: OrgMembersTableProps) {
  const [search, setSearch] = useState('');
  const filteredMembers = useMemo(
    () => filterMembers(members, search),
    [members, search]
  );

  const { sortedItems, requestSort, getSortDirection } = useSortableData(
    filteredMembers,
    memberSortAccessors,
    { key: 'name', direction: 'asc' }
  );

  return (
    <>
      <TableSearch
        label="Search members by name or position"
        placeholder="Search members"
        value={search}
        onChange={setSearch}
        w={280}
        mb="sm"
      />
      {sortedItems.length === 0 ? (
        <EmptyState
          compact
          icon={<Search size={24} />}
          title="No members match your search"
        />
      ) : (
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
                <th>ACCOUNT</th>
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
                  <td>
                    {`${member.firstName} ${member.lastName}`}
                    <Text size="xs" color="dimmed" weight={400}>
                      {member.email}
                    </Text>
                  </td>
                  <td>{member.position}</td>
                  <td>
                    <Badge color="violet.7" size="lg">
                      {member.role}
                    </Badge>
                  </td>
                  <td>
                    {member.isDemo ? (
                      <Badge color="gray" size="lg" variant="light">
                        Demo
                      </Badge>
                    ) : (
                      <Badge color="teal" size="lg" variant="light">
                        Active
                      </Badge>
                    )}
                  </td>
                  <td>{dayjs(member.createdAt).format('DD MMM YYYY')}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </>
  );
}

export default OrgMembersTable;
