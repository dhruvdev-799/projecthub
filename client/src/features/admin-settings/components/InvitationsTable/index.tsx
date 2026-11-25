import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  Table,
  Text,
  Tooltip,
} from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import dayjs from 'dayjs';
import React, { useState } from 'react';
import { AlertCircle, Ban, Check, MailForward, Send } from 'tabler-icons-react';

import {
  Invitation,
  InvitationStatus,
  useResendInvitation,
  useRevokeInvitation,
} from 'api/organizations/invitations';
import EmptyState from 'components/EmptyState';
import { getApiErrorMessage } from 'utils/columns';

import styles from '../OrgMembersTable/OrgMembersTable.module.css';

const STATUS: Record<InvitationStatus, { label: string; color: string }> = {
  pending: { label: 'Pending', color: 'blue' },
  expired: { label: 'Expired', color: 'orange' },
  accepted: { label: 'Accepted', color: 'teal' },
  revoked: { label: 'Revoked', color: 'gray' },
};

function RevokeInvitationModal({
  invitation,
  orgId,
  onClose,
}: {
  invitation: Invitation | null;
  orgId: string;
  onClose: () => void;
}) {
  const revoke = useRevokeInvitation(orgId);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setError(null);
    onClose();
  };

  const handleRevoke = () => {
    if (!invitation) return;
    setError(null);
    revoke.mutate(invitation._id, {
      onSuccess: () => {
        showNotification({
          title: 'Invitation revoked',
          message: `The link sent to ${invitation.email} no longer works.`,
          color: 'teal',
          icon: <Check />,
        });
        close();
      },
      onError: (err) =>
        setError(
          getApiErrorMessage(err, 'The invitation could not be revoked.')
        ),
    });
  };

  return (
    <Modal
      opened={Boolean(invitation)}
      onClose={close}
      overlayOpacity={0.5}
      shadow="xs"
      withCloseButton={false}
      centered
    >
      <Text weight={700} size={20} mb="md">
        Revoke invitation?
      </Text>
      {error && (
        <Alert color="red" icon={<AlertCircle size={18} />} mb="md">
          {error}
        </Alert>
      )}
      <Text size={15}>
        {invitation &&
          `The link sent to ${invitation.email} will stop working. You can invite them again later.`}
      </Text>
      <Group mt={25} position="right">
        <Button variant="default" onClick={close} disabled={revoke.isLoading}>
          Cancel
        </Button>
        <Button color="red" onClick={handleRevoke} loading={revoke.isLoading}>
          Revoke invitation
        </Button>
      </Group>
    </Modal>
  );
}

type InvitationsTableProps = {
  invitations: Invitation[];
  orgId: string;
  /** Called with the dev-only link after a resend, if the server returned one */
  onDevLink?: (link: string) => void;
};

function InvitationsTable({
  invitations,
  orgId,
  onDevLink,
}: InvitationsTableProps) {
  const resend = useResendInvitation(orgId);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Invitation | null>(null);

  const handleResend = (invitation: Invitation) => {
    setResendingId(invitation._id);
    resend.mutate(invitation._id, {
      onSuccess: (sent) => {
        showNotification({
          title: 'Invitation resent',
          message: `A new link was sent to ${invitation.email}. Earlier links no longer work.`,
          color: 'teal',
          icon: <MailForward />,
        });
        if (sent.devInviteLink) onDevLink?.(sent.devInviteLink);
      },
      onError: (err) =>
        showNotification({
          title: 'Could not resend the invitation',
          message: getApiErrorMessage(err, 'Please try again.'),
          color: 'red',
          icon: <AlertCircle />,
        }),
      onSettled: () => setResendingId(null),
    });
  };

  if (invitations.length === 0) {
    return (
      <EmptyState
        compact
        icon={<Send size={24} />}
        title="No invitations yet"
        description="Invite people by email. They appear here until they accept."
      />
    );
  }

  return (
    <>
      <div className={styles.container}>
        <Table
          withBorder
          className={styles.table}
          verticalSpacing="md"
          horizontalSpacing={20}
          aria-label="Invitations"
        >
          <thead>
            <tr>
              <th>NAME</th>
              <th>EMAIL</th>
              <th>ROLE</th>
              <th>STATUS</th>
              <th>DETAILS</th>
              <th className={styles.action}>&nbsp;</th>
            </tr>
          </thead>
          <tbody>
            {invitations.map((invitation) => {
              const status = STATUS[invitation.status];
              const open =
                invitation.status === 'pending' ||
                invitation.status === 'expired';
              let details = '';
              if (invitation.status === 'accepted' && invitation.acceptedAt) {
                details = `Joined ${dayjs(invitation.acceptedAt).format('DD MMM YYYY')}`;
              } else if (
                invitation.status === 'revoked' &&
                invitation.revokedAt
              ) {
                details = `Revoked ${dayjs(invitation.revokedAt).format('DD MMM YYYY')}`;
              } else if (invitation.status === 'expired') {
                details = `Expired ${dayjs(invitation.expiresAt).format('DD MMM YYYY HH:mm')}`;
              } else {
                details = `Expires ${dayjs(invitation.expiresAt).format('DD MMM YYYY HH:mm')}`;
              }
              return (
                <tr key={invitation._id}>
                  <td>{`${invitation.firstName} ${invitation.lastName}`}</td>
                  <td>{invitation.email}</td>
                  <td>
                    <Badge color="violet.7" size="lg">
                      {invitation.role}
                    </Badge>
                  </td>
                  <td>
                    <Badge color={status.color} size="lg" variant="light">
                      {status.label}
                    </Badge>
                  </td>
                  <td>
                    <Text size="sm" color="dimmed">
                      {details}
                      {invitation.sendCount > 1 &&
                        ` · sent ${invitation.sendCount} times`}
                    </Text>
                  </td>
                  <td>
                    {open && (
                      <Group spacing="xs" noWrap>
                        <Tooltip label="Send a new link" withArrow>
                          <Button
                            size="xs"
                            variant="light"
                            leftIcon={<MailForward size={14} />}
                            loading={resendingId === invitation._id}
                            onClick={() => handleResend(invitation)}
                            aria-label={`Resend invitation to ${invitation.email}`}
                          >
                            Resend
                          </Button>
                        </Tooltip>
                        <Button
                          size="xs"
                          variant="subtle"
                          color="red"
                          leftIcon={<Ban size={14} />}
                          onClick={() => setRevoking(invitation)}
                          aria-label={`Revoke invitation to ${invitation.email}`}
                        >
                          Revoke
                        </Button>
                      </Group>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </div>
      <RevokeInvitationModal
        invitation={revoking}
        orgId={orgId}
        onClose={() => setRevoking(null)}
      />
    </>
  );
}

export default InvitationsTable;
