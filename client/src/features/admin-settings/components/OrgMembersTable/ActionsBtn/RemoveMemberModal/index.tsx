import { Alert, Button, Group, List, Modal, Text } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, Check } from 'tabler-icons-react';

import { useRemoveMember } from 'api/organizations/members';
import { User } from 'types';
import { getApiErrorMessage } from 'utils/columns';

type RemoveMemberModalProps = {
  opened: boolean;
  onClose: () => void;
  member: User<string>;
  orgId: string;
};

function RemoveMemberModal({
  opened,
  onClose,
  member,
  orgId,
}: RemoveMemberModalProps) {
  const removeMember = useRemoveMember(orgId);
  const [error, setError] = useState<string | null>(null);
  const name = `${member.firstName} ${member.lastName}`;

  const handleRemove = () => {
    setError(null);
    removeMember.mutate(member._id, {
      onSuccess: (result) => {
        showNotification({
          title: 'Member removed',
          message: `${name} was removed${
            result.issuesUnassigned
              ? ` and ${result.issuesUnassigned} of their issues were unassigned`
              : ''
          }.`,
          color: 'teal',
          icon: <Check />,
        });
        onClose();
      },
      onError: (err) =>
        setError(getApiErrorMessage(err, 'The member could not be removed.')),
    });
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      overlayOpacity={0.5}
      shadow="xs"
      withCloseButton={false}
      centered
    >
      <Group spacing={6} mb="md">
        <AlertTriangle color="#DE350B" size={24} />
        <Text weight={700} size={20}>
          {`Remove ${name}?`}
        </Text>
      </Group>
      {error && (
        <Alert color="red" icon={<AlertCircle size={18} />} mb="md">
          {error}
        </Alert>
      )}
      <Text size={15} mb={6}>
        They will lose access to this organization and its projects:
      </Text>
      <List size={14} spacing={2} withPadding>
        <List.Item>Issues assigned to them become unassigned.</List.Item>
        <List.Item>
          Issues, comments and history they created are kept.
        </List.Item>
        <List.Item>Their account is not deleted.</List.Item>
      </List>
      <Group mt={25} position="right">
        <Button
          variant="default"
          onClick={onClose}
          disabled={removeMember.isLoading}
        >
          Cancel
        </Button>
        <Button
          color="red.8"
          onClick={handleRemove}
          loading={removeMember.isLoading}
        >
          Remove member
        </Button>
      </Group>
    </Modal>
  );
}

export default RemoveMemberModal;
