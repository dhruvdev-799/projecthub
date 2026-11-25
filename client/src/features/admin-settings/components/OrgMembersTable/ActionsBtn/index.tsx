import { Button, Menu } from '@mantine/core';
import React, { useState } from 'react';
import { ChevronDown, Edit, Trash } from 'tabler-icons-react';

import { User } from 'types';

import EditRoleModal from './EditRoleModal';
import RemoveMemberModal from './RemoveMemberModal';

type ActionsBtnProps = {
  member: User<string>;
  orgId: string;
};

function ActionsBtn({ member, orgId }: ActionsBtnProps) {
  const [editOpened, setEditOpened] = useState(false);
  const [removeOpened, setRemoveOpened] = useState(false);

  return (
    <>
      <Menu>
        <Menu.Target>
          <Button
            variant="outline"
            rightIcon={<ChevronDown size={16} />}
            pl={10}
            pr={6}
            miw={95}
            aria-label={`Actions for ${member.firstName} ${member.lastName}`}
          >
            Actions
          </Button>
        </Menu.Target>
        <Menu.Dropdown fw={400}>
          <Menu.Item
            icon={<Edit size={18} />}
            onClick={() => setEditOpened(true)}
          >
            Edit role and position
          </Menu.Item>
          <Menu.Item
            icon={<Trash size={18} />}
            color="red.8"
            onClick={() => setRemoveOpened(true)}
          >
            Remove member
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <EditRoleModal
        opened={editOpened}
        onClose={() => setEditOpened(false)}
        member={member}
        orgId={orgId}
      />
      <RemoveMemberModal
        opened={removeOpened}
        onClose={() => setRemoveOpened(false)}
        member={member}
        orgId={orgId}
      />
    </>
  );
}

export default ActionsBtn;
