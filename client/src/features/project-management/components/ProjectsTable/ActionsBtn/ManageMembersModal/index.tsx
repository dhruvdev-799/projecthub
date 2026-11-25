import {
  Alert,
  Button,
  Group,
  Modal,
  MultiSelect,
  Skeleton,
  Text,
} from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import React, { useMemo, useState } from 'react';
import { AlertCircle, Check } from 'tabler-icons-react';

import { useGetOrg } from 'api/organizations/getOrg';
import { useSetProjectMembers } from 'api/organizations/members';
import ModalHeader from 'components/ModalHeader';
import { Project } from 'types';
import { getApiErrorMessage } from 'utils/columns';

type ManageMembersModalProps = {
  opened: boolean;
  onClose: () => void;
  project: Project;
  orgId: string | undefined;
};

function ManageMembersForm({
  onClose,
  project,
  orgId,
}: Omit<ManageMembersModalProps, 'opened'>) {
  const { data: org, isLoading, isError } = useGetOrg(orgId);
  const setMembers = useSetProjectMembers(orgId);
  const [selected, setSelected] = useState<string[]>(
    project.members.map((member) => member._id)
  );
  const [error, setError] = useState<string | null>(null);

  const options = useMemo(
    () =>
      (org?.members ?? []).map((member) => ({
        value: member._id,
        label: `${member.firstName} ${member.lastName}${
          member.role ? ` (${member.role})` : ''
        }`,
      })),
    [org]
  );

  const removed = project.members.filter(
    (member) => !selected.includes(member._id)
  );

  const handleSave = () => {
    setError(null);
    if (selected.length === 0) {
      setError('A project needs at least one member');
      return;
    }
    setMembers.mutate(
      { projectId: project._id, members: selected },
      {
        onSuccess: (result) => {
          showNotification({
            title: 'Project members updated',
            message: `${project.name} now has ${selected.length} ${
              selected.length === 1 ? 'member' : 'members'
            }${
              result.issuesUnassigned
                ? `; ${result.issuesUnassigned} issues were unassigned`
                : ''
            }.`,
            color: 'teal',
            icon: <Check />,
          });
          onClose();
        },
        onError: (err) =>
          setError(getApiErrorMessage(err, 'Members could not be updated.')),
      }
    );
  };

  if (isLoading) return <Skeleton height={36} radius="sm" />;
  if (isError) {
    return (
      <Text color="red.8" size="sm">
        Organization members could not be loaded.
      </Text>
    );
  }

  return (
    <>
      <Text size="sm" color="dimmed" mb="md">
        Members can see the project board, work on issues and be assigned. Only
        people in your organization can be added; use Admin Settings to add
        someone new to the organization first.
      </Text>
      {error && (
        <Alert color="red" icon={<AlertCircle size={18} />} mb="md">
          {error}
        </Alert>
      )}
      <MultiSelect
        label="Project members"
        data={options}
        value={selected}
        onChange={setSelected}
        searchable
        clearable={false}
        nothingFound="No matching organization members"
      />
      {removed.length > 0 && (
        <Text size="sm" color="orange.8" mt="sm">
          {`Removing ${removed
            .map((member) => `${member.firstName} ${member.lastName}`)
            .join(', ')} will unassign their issues in this project.`}
        </Text>
      )}
      <Group position="right" spacing={20} mt={24}>
        <Button
          variant="outline"
          onClick={onClose}
          disabled={setMembers.isLoading}
        >
          Cancel
        </Button>
        <Button onClick={handleSave} loading={setMembers.isLoading}>
          Save members
        </Button>
      </Group>
    </>
  );
}

function ManageMembersModal({
  opened,
  onClose,
  project,
  orgId,
}: ManageMembersModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      overlayOpacity={0.5}
      shadow="xs"
      withCloseButton={false}
      transitionDuration={300}
      centered
      size={560}
    >
      <ModalHeader
        title={`Manage Members: ${project.name}`}
        onClose={onClose}
        ariaLabel="Close manage members dialog"
      />
      <ManageMembersForm onClose={onClose} project={project} orgId={orgId} />
    </Modal>
  );
}

export default ManageMembersModal;
