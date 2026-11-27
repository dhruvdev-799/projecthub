import { Alert, Anchor, Button, Group, Loader, Text, Tooltip } from '@mantine/core';
import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  InfoCircle,
  UserCheck,
  UserPlus,
} from 'tabler-icons-react';

import { useGetOrg } from 'api/organizations/getOrg';
import { useInvitations } from 'api/organizations/invitations';
import { useGetProjects } from 'api/projects/getProjects';
import MainHeading from 'components/MainHeading';
import NotFound from 'components/NotFound';
import { useUser } from 'hooks/useUser';

import AddMemberModal from '../AddMemberModal';
import InvitationsTable from '../InvitationsTable';
import InviteMemberModal from '../InviteMemberModal';
import OrgMembersTable from '../OrgMembersTable';
import OrgTable from '../OrgTable';
import PageSkeleton from '../PageSkeleton';
import styles from './AdminSettings.module.css';

const DEMO_TOOLTIP =
  'Demo organizations are temporary. Register your own account to invite people.';

export function AdminSettings() {
  const { user } = useUser();
  const isAdmin = user.role === 'admin';
  const { data: org, isLoading, isError } = useGetOrg(user.org?._id);
  const invitations = useInvitations(user.org?._id, isAdmin);
  const { data: projectsData } = useGetProjects(user.org?._id, user._id);
  const [inviteOpened, setInviteOpened] = useState(false);
  const [addOpened, setAddOpened] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);
  // Demo organizations are deleted after 12.5 hours, so the server does not
  // allow adding or inviting people to them
  const isDemo = Boolean(user.isDemo);

  const projectOptions = useMemo(
    () =>
      (projectsData?.projects ?? []).map((project) => ({
        value: project._id,
        label: project.name,
      })),
    [projectsData]
  );

  if (!isAdmin) {
    return <NotFound />;
  }

  if (isLoading) {
    return <PageSkeleton />;
  }

  if (isError) {
    return <NotFound />;
  }

  const disabledButton = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    variant: 'filled' | 'default'
  ) => (
    <Tooltip
      label={DEMO_TOOLTIP}
      disabled={!isDemo}
      withArrow
      multiline
      width={260}
    >
      <div>
        <Button
          leftIcon={icon}
          onClick={onClick}
          disabled={isDemo}
          variant={variant}
        >
          {label}
        </Button>
      </div>
    </Tooltip>
  );

  return (
    <>
      <MainHeading
        title="Admin Settings"
        description="Manage your organization and change what each member is allowed to do. Admins manage everything, project managers manage projects and board columns, and members work on issues."
        actions={
          <Group spacing="sm">
            {disabledButton(
              'Add existing account',
              <UserCheck size={16} />,
              () => setAddOpened(true),
              'default'
            )}
            {disabledButton(
              'Invite member',
              <UserPlus size={16} />,
              () => setInviteOpened(true),
              'filled'
            )}
          </Group>
        }
      />
      {isDemo && (
        <Alert icon={<InfoCircle size={18} />} color="blue" mt="md">
          You are using a temporary demo organization. You can change roles,
          positions and remove demo members here. To invite real people,
          register an account; you become the admin of your own organization.
        </Alert>
      )}
      <InviteMemberModal
        opened={inviteOpened}
        onClose={() => setInviteOpened(false)}
        orgId={org._id}
        projects={projectOptions}
      />
      <AddMemberModal
        opened={addOpened}
        onClose={() => setAddOpened(false)}
        orgId={org._id}
      />
      <h2 className={styles.title}>Your Organization</h2>
      <OrgTable org={org} />
      <h2 className={styles.title}>Organization Members</h2>
      <OrgMembersTable members={org.members} user={user} orgId={org._id} />
      <h2 className={styles.title}>Invitations</h2>
      {devLink && (
        <Alert
          color="yellow"
          title="Development only: newest invitation link"
          withCloseButton
          onClose={() => setDevLink(null)}
          mb="md"
        >
          <Anchor
            href={devLink}
            target="_blank"
            rel="noreferrer"
            size="sm"
            sx={{ wordBreak: 'break-all' }}
          >
            {devLink}
          </Anchor>
        </Alert>
      )}
      {invitations.isLoading && (
        <Group spacing="xs">
          <Loader size="sm" />
          <Text size="sm" color="dimmed">
            Loading invitations…
          </Text>
        </Group>
      )}
      {invitations.isError && (
        <Alert color="red" icon={<AlertCircle size={18} />}>
          Invitations could not be loaded.
          {' '}
          <Anchor
            component="button"
            type="button"
            onClick={() => {
              invitations.refetch().catch(() => undefined);
            }}
          >
            Try again
          </Anchor>
        </Alert>
      )}
      {invitations.data && (
        <InvitationsTable
          invitations={invitations.data}
          orgId={org._id}
          onDevLink={setDevLink}
        />
      )}
    </>
  );
}
