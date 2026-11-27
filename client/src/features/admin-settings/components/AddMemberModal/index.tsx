import {
  Alert,
  Button,
  Group,
  Modal,
  Select,
  SimpleGrid,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm, zodResolver } from '@mantine/form';
import { showNotification } from '@mantine/notifications';
import React, { useState } from 'react';
import { AlertCircle, Check } from 'tabler-icons-react';
import { z } from 'zod';

import { AddMemberInput, useAddMember } from 'api/organizations/members';
import ModalHeader from 'components/ModalHeader';
import { getApiErrorMessage } from 'utils/columns';

export const addMemberSchema = z.object({
  email: z.string().trim().email({ message: 'Enter a valid email address' }),
  role: z.enum(['admin', 'project manager', 'member']),
  position: z.string().trim().min(1, { message: 'Enter a position' }).max(100),
});

type AddMemberModalProps = {
  opened: boolean;
  onClose: () => void;
  orgId: string;
};

function AddMemberForm({
  onClose,
  orgId,
}: Omit<AddMemberModalProps, 'opened'>) {
  const addMember = useAddMember(orgId);
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    initialValues: {
      email: '',
      role: 'member' as AddMemberInput['role'],
      position: '',
    },
    validate: zodResolver(addMemberSchema),
  });

  type FormValues = typeof form.values;

  const handleSubmit = (values: FormValues) => {
    setError(null);
    addMember.mutate(
      {
        email: values.email.trim(),
        role: values.role,
        position: values.position.trim(),
      },
      {
        onSuccess: (result) => {
          showNotification({
            title: 'Member added',
            message: `${result.user.firstName} ${result.user.lastName} joined the organization.`,
            color: 'teal',
            icon: <Check />,
          });
          onClose();
        },
        onError: (err) =>
          setError(getApiErrorMessage(err, 'The member could not be added.')),
      }
    );
  };

  return (
    <form onSubmit={form.onSubmit(handleSubmit)}>
      <Text size="sm" color="dimmed" mb="md">
        Use this for people who already registered a ProjectHub account but
        are not in an organization yet. They are added straight away. To bring
        in someone new, use Invite member instead.
      </Text>
      {error && (
        <Alert color="red" icon={<AlertCircle size={18} />} mb="md">
          {error}
        </Alert>
      )}
      <TextInput
        label="Account email"
        withAsterisk
        type="email"
        mb="sm"
        data-autofocus
        {...form.getInputProps('email')}
      />
      <SimpleGrid cols={2} breakpoints={[{ maxWidth: 500, cols: 1 }]}>
        <Select
          label="Role"
          withAsterisk
          data={[
            { value: 'admin', label: 'Admin' },
            { value: 'project manager', label: 'Project Manager' },
            { value: 'member', label: 'Member' },
          ]}
          {...form.getInputProps('role')}
        />
        <TextInput
          label="Position"
          withAsterisk
          placeholder="e.g. Software Engineer"
          {...form.getInputProps('position')}
        />
      </SimpleGrid>
      <Group position="right" spacing={20} mt={24}>
        <Button
          variant="outline"
          onClick={onClose}
          disabled={addMember.isLoading}
        >
          Cancel
        </Button>
        <Button type="submit" loading={addMember.isLoading}>
          Add account
        </Button>
      </Group>
    </form>
  );
}

function AddMemberModal({ opened, onClose, orgId }: AddMemberModalProps) {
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
        title="Add Existing Account"
        onClose={onClose}
        ariaLabel="Close add existing account dialog"
      />
      <AddMemberForm onClose={onClose} orgId={orgId} />
    </Modal>
  );
}

export default AddMemberModal;
