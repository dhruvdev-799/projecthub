import { Button, Table, Tooltip } from '@mantine/core';
import dayjs from 'dayjs';
import React from 'react';
import { Trash } from 'tabler-icons-react';

import { Organization } from 'types';

import styles from './OrgTable.module.css';

type OrgTableProps = {
  org: Organization;
};

function OrgTable({ org }: OrgTableProps) {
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
            <th>NAME</th>
            <th>CREATED AT</th>
            <th>MEMBERS</th>
            <th>PROJECTS</th>
            <th className={styles.delete}>&nbsp;</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{org.name}</td>
            <td>{dayjs(org.createdAt).format('DD MMM YYYY')}</td>
            <td>{org.members.length}</td>
            <td>{org.projects.length}</td>
            <td>
              {/* Deleting a whole organization (all projects, issues and
                  memberships) is not implemented, so the action is shown as
                  unavailable instead of pretending to work */}
              <Tooltip
                label="Deleting an organization is not supported. Remove members and delete projects individually instead."
                withArrow
                multiline
                width={260}
              >
                <div>
                  <Button
                    color="red.8"
                    size="md"
                    leftIcon={<Trash size={18} />}
                    miw={210}
                    pl={6}
                    pr={10}
                    disabled
                  >
                    Delete Organization
                  </Button>
                </div>
              </Tooltip>
            </td>
          </tr>
        </tbody>
      </Table>
    </div>
  );
}

export default OrgTable;
