import {
  Alert,
  Anchor,
  Button,
  CopyButton,
  Group,
  Modal,
  MultiSelect,
  Select,
  SimpleGrid,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm, zodResolver } from '@mantine/form';
import { showNotification } from '@mantine/notifications';
import React, { useState } from 'react';
import { AlertCircle, Check, MailForward } from 'tabler-icons-react';
import { z } from 'zod';

import {
  InvitationSent,
  InviteMemberInput,
  useInviteMember,
} from 'api/organizations/invitations';
import ModalHeader from 'components/ModalHeader';
import { getApiErrorMessage } from 'utils/columns';

export const inviteMemberSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, { message: 'Enter a first name' })
    .max(100),
  lastName: z.string().trim().min(1, { message: 'Enter a last name' }).max(100),
  email: z.string().trim().email({ message: 'Enter a valid email address' }),
  role: z.enum(['admin', 'project manager', 'member']),
  position: z.string().trim().max(100),
  projectIds: z.array(z.string()),
});

export type ProjectOption = { value: string; label: string };

type InviteMemberModalProps = {
  opened: boolean;
  onClose: () => void;
  orgId: string;
  projects: ProjectOption[];
};

/** Shown after sending; development servers also return the link itself. */
function InvitationSentView({
  sent,
  onClose,
}: {
  sent: InvitationSent;
  onClose: () => void;
}) {
  const { invitation, devInviteLink } = sent;
  return (
    <>
      <Alert color="teal" icon={<Check size={18} />} mb="md">
        <Text size="sm" mb={4}>
          Invitation sent to
          {' '}
          <b>{invitation.email}</b>
          .
        </Text>
        <Text size="sm">
          {`The link expires on ${new Date(
            invitation.expiresAt
          ).toLocaleString()} and can be used once. No account exists until ${
            invitation.firstName
          } accepts it.`}
        </Text>
      </Alert>
      {devInviteLink && (
        <Alert color="yellow" title="Development only" mb="md">
          <Text size="sm" mb="xs">
            This server is not sending real email, so here is the invitation
            link for testing. It is never shown in production.
          </Text>
          <Group spacing="xs" noWrap>
            <Anchor
              href={devInviteLink}
              target="_blank"
              rel="noreferrer"
              size="sm"
              sx={{ wordBreak: 'break-all' }}
              data-testid="dev-invite-link"
            >
              {devInviteLink}
            </Anchor>
            <CopyButton value={devInviteLink}>
              {({ copied, copy }) => (
                <Button size="xs" variant="light" onClick={copy}>
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              )}
            </CopyButton>
          </Group>
        </Alert>
      )}
      <Group position="right" mt={24}>
        <Button onClick={onClose}>Done</Button>
      </Group>
    </>
  );
}

function InviteMemberForm({
  orgId,
  projects,
  onClose,
  onSent,
}: Omit<InviteMemberModalProps, 'opened'> & {
  onSent: (sent: InvitationSent) => void;
}) {
  const invite = useInviteMember(orgId);
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    initialValues: {
      firstName: '',
      lastName: '',
      email: '',
      role: 'member' as InviteMemberInput['role'],
      position: '',
      projectIds: [] as string[],
    },
    validate: zodResolver(inviteMemberSchema),
  });

  const handleSubmit = (values: typeof form.values) => {
    setError(null);
    invite.mutate(
      {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim(),
        role: values.role,
        position: values.position.trim() || undefined,
        projectIds: values.projectIds,
      },
      {
        onSuccess: (sent) => {
          showNotification({
            title: 'Invitation sent',
            message: `${sent.invitation.firstName} will get an email to activate their account.`,
            color: 'teal',
            icon: <MailForward />,
          });
          onSent(sent);
        },
        onError: (err) =>
          setError(
            getApiErrorMessage(err, 'The invitation could not be sent.')
          ),
      }
    );
  };

  return (
    <form onSubmit={form.onSubmit(handleSubmit)}>
      <Text size="sm" color="dimmed" mb="md">
        They will get an email with a single-use link to set their password.
        Their account is only created once they accept.
      </Text>
      {error && (
        <Alert color="red" icon={<AlertCircle size={18} />} mb="md">
          {error}
        </Alert>
      )}
      <SimpleGrid cols={2} breakpoints={[{ maxWidth: 500, cols: 1 }]} mb="sm">
        <TextInput
          label="First name"
          withAsterisk
          data-autofocus
          {...form.getInputProps('firstName')}
        />
        <TextInput
          label="Last name"
          withAsterisk
          {...form.getInputProps('lastName')}
        />
      </SimpleGrid>
      <TextInput
        label="Email"
        withAsterisk
        type="email"
        mb="sm"
        {...form.getInputProps('email')}
      />
      <SimpleGrid cols={2} breakpoints={[{ maxWidth: 500, cols: 1 }]} mb="sm">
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
          placeholder="e.g. Software Engineer"
          {...form.getInputProps('position')}
        />
      </SimpleGrid>
      <MultiSelect
        label="Projects"
        description="Optional: they join these projects when they accept"
        placeholder={projects.length ? 'Choose projects' : 'No projects yet'}
        data={projects}
        disabled={projects.length === 0}
        searchable
        clearable
        nothingFound="No matching projects"
        {...form.getInputProps('projectIds')}
      />
      <Group position="right" spacing={20} mt={24}>
        <Button variant="outline" onClick={onClose} disabled={invite.isLoading}>
          Cancel
        </Button>
        <Button type="submit" loading={invite.isLoading}>
          Send invitation
        </Button>
      </Group>
    </form>
  );
}

function InviteMemberModal({
  opened,
  onClose,
  orgId,
  projects,
}: InviteMemberModalProps) {
  const [sent, setSent] = useState<InvitationSent | null>(null);
  const close = () => {
    setSent(null);
    onClose();
  };
  return (
    <Modal
      opened={opened}
      onClose={close}
      overlayOpacity={0.5}
      shadow="xs"
      withCloseButton={false}
      transitionDuration={300}
      centered
      size={560}
    >
      <ModalHeader
        title={sent ? 'Invitation Sent' : 'Invite Member'}
        onClose={close}
        ariaLabel="Close invite member dialog"
      />
      {sent ? (
        <InvitationSentView sent={sent} onClose={close} />
      ) : (
        <InviteMemberForm
          orgId={orgId}
          projects={projects}
          onClose={close}
          onSent={setSent}
        />
      )}
    </Modal>
  );
}

export default InviteMemberModal;
