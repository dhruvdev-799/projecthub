import { ActionIcon, Menu } from '@mantine/core';
import React, { useState } from 'react';
import { Dots, Edit, Trash } from 'tabler-icons-react';

import { Column } from 'types';

import DeleteColumnModal from '../DeleteColumnModal';
import RenameColumnModal from '../RenameColumnModal';

type ColumnMenuProps = {
  column: Column;
  columns: Column[];
  projectId: string;
  orgId: string | undefined;
};

function ColumnMenu({ column, columns, projectId, orgId }: ColumnMenuProps) {
  const [renameOpened, setRenameOpened] = useState(false);
  const [deleteOpened, setDeleteOpened] = useState(false);

  let deleteDisabledReason: string | null = null;
  if (column.isDoneColumn) {
    deleteDisabledReason = 'Completion column cannot be deleted';
  } else if (columns.length <= 1) {
    deleteDisabledReason = 'A board needs at least one column';
  }

  return (
    <>
      <Menu position="bottom-end" withinPortal>
        <Menu.Target>
          <ActionIcon
            size="sm"
            color="dark.3"
            aria-label={`Column actions for ${column.name}`}
          >
            <Dots size={16} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item
            icon={<Edit size={16} />}
            onClick={() => setRenameOpened(true)}
          >
            Rename column
          </Menu.Item>
          <Menu.Item
            icon={<Trash size={16} />}
            color="red.8"
            disabled={!!deleteDisabledReason}
            onClick={() => setDeleteOpened(true)}
          >
            {deleteDisabledReason ?? 'Delete column'}
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <RenameColumnModal
        opened={renameOpened}
        onClose={() => setRenameOpened(false)}
        column={column}
        columns={columns}
        projectId={projectId}
        orgId={orgId}
      />
      <DeleteColumnModal
        opened={deleteOpened}
        onClose={() => setDeleteOpened(false)}
        column={column}
        columns={columns}
        projectId={projectId}
        orgId={orgId}
      />
    </>
  );
}

export default ColumnMenu;
