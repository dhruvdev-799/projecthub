import { Table, Badge } from '@mantine/core';
import dayjs from 'dayjs';
import React, { useMemo, useState } from 'react';
import { Search } from 'tabler-icons-react';

import { useGetOrg } from 'api/organizations/getOrg';
import Card from 'components/Card/Card';
import EmptyState from 'components/EmptyState';
import FailedToLoad from 'components/FailedToLoad';
import SortableTh from 'components/SortableTh';
import TableSearch from 'components/TableSearch';
import { useSortableData } from 'hooks/useSortableData';
import { Organization } from 'types';
import { filterMembers, memberSortAccessors } from 'utils/sortAccessors';

import styles from './MembersTable.module.css';
import TableSkeleton from './TableSkeleton';

type MembersTableProps = {
  orgId: string | undefined;
};

const NO_MEMBERS: Organization['members'] = [];

function MembersTable({ orgId }: MembersTableProps) {
  const { data: org, isLoading, isError } = useGetOrg(orgId);
  const [search, setSearch] = useState('');
  const filteredMembers = useMemo(
    () => filterMembers(org?.members ?? NO_MEMBERS, search),
    [org?.members, search]
  );
  const {
    sortedItems: members,
    requestSort,
    getSortDirection,
  } = useSortableData(filteredMembers, memberSortAccessors, {
    key: 'name',
    direction: 'asc',
  });

  if (isLoading) {
    return <TableSkeleton />;
  }

  if (isError) {
    return (
      <Card>
        <FailedToLoad />
      </Card>
    );
  }

  return (
    <>
      <TableSearch
        label="Search organization members by name or position"
        placeholder="Search members"
        value={search}
        onChange={setSearch}
        w={280}
        mb="sm"
      />
      {members.length === 0 ? (
        <Card>
          <EmptyState
            compact
            icon={<Search size={24} />}
            title="No members match your search"
          />
        </Card>
      ) : (
        <div className={styles.container}>
          <Table
            verticalSpacing="md"
            fontSize={16}
            className={styles.table}
            horizontalSpacing={20}
            withBorder
          >
            <thead>
              <tr>
                <SortableTh
                  sorted={getSortDirection('name')}
                  onSort={() => requestSort('name')}
                >
                  Name
                </SortableTh>
                <SortableTh
                  sorted={getSortDirection('position')}
                  onSort={() => requestSort('position')}
                >
                  Position
                </SortableTh>
                <SortableTh
                  sorted={getSortDirection('role')}
                  onSort={() => requestSort('role')}
                >
                  Role
                </SortableTh>
                <SortableTh
                  sorted={getSortDirection('memberSince')}
                  onSort={() => requestSort('memberSince')}
                >
                  Member Since
                </SortableTh>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member._id}>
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
      )}
    </>
  );
}

export default MembersTable;
