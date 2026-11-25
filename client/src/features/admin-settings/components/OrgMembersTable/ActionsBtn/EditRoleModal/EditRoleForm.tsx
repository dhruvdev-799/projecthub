import {
  Accordion,
  Alert,
  Button,
  Group,
  List,
  Select,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { showNotification } from '@mantine/notifications';
import React, { useState } from 'react';
import { AlertCircle, Check } from 'tabler-icons-react';

import { useUpdateMember } from 'api/organizations/members';
import { User } from 'types';
import { getApiErrorMessage } from 'utils/columns';

type EditRoleFormProps = {
  onClose: () => void;
  member: User<string>;
  orgId: string;
};

function EditRoleForm({ onClose, member, orgId }: EditRoleFormProps) {
  const form = useForm({
    initialValues: {
      role: member.role,
      position: member.position ?? '',
    },
    validate: {
      position: (value) => (value.trim() ? null : 'Enter a position'),
    },
  });
  const [error, setError] = useState<string | null>(null);

  const updateUserRoleMutation = useUpdateMember(orgId);

  type FormValues = typeof form.values;

  const handleSubmit = (values: FormValues) => {
    setError(null);
    updateUserRoleMutation.mutate(
      {
        userId: member._id,
        changes: { role: values.role, position: values.position.trim() },
      },
      {
        onSuccess: () => {
          showNotification({
            title: 'Member updated',
            message: `${member.firstName} ${member.lastName} was updated.`,
            color: 'teal',
            icon: <Check />,
          });
          onClose();
        },
        onError: (err) => {
          // e.g. the last admin cannot be demoted
          setError(
            getApiErrorMessage(err, 'Failed to update. Please try again.')
          );
        },
      }
    );
  };

  return (
    <>
      <Accordion
        variant="contained"
        order={4}
        defaultValue={member.role && [member.role]}
        multiple
        styles={{
          label: {
            fontWeight: 600,
          },
        }}
      >
        <Accordion.Item value="admin">
          <Accordion.Control>Admin</Accordion.Control>
          <Accordion.Panel>
            <Text size={14}>Access to:</Text>
            <List size={14} withPadding>
              <List.Item>Dashboard</List.Item>
              <List.Item>Projects</List.Item>
              <List.Item>Project Management</List.Item>
              <List.Item>Admin Settings</List.Item>
            </List>
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="project manager">
          <Accordion.Control>Project Manager</Accordion.Control>
          <Accordion.Panel>
            <Text size={14}>Access to:</Text>
            <List size={14} withPadding>
              <List.Item>Dashboard</List.Item>
              <List.Item>Projects</List.Item>
              <List.Item>Project Management</List.Item>
            </List>
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="member">
          <Accordion.Control>Member</Accordion.Control>
          <Accordion.Panel>
            <Text size={14}>Access to:</Text>
            <List size={14} withPadding>
              <List.Item>Dashboard</List.Item>
              <List.Item>Projects</List.Item>
            </List>
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
      <form onSubmit={form.onSubmit(handleSubmit)}>
        {error && (
          <Alert color="red" icon={<AlertCircle size={18} />} mt={20}>
            {error}
          </Alert>
        )}
        <Select
          label="Role"
          data={[
            { value: 'admin', label: 'Admin' },
            { value: 'project manager', label: 'Project Manager' },
            { value: 'member', label: 'Member' },
          ]}
          mt={20}
          size="md"
          {...form.getInputProps('role')}
        />
        <TextInput
          label="Position"
          mt="md"
          size="md"
          {...form.getInputProps('position')}
        />
        <Group position="right" spacing={20} mt={30}>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!form.isDirty()}
            loading={updateUserRoleMutation.isLoading}
          >
            Update
          </Button>
        </Group>
      </form>
    </>
  );
}

export default EditRoleForm;
