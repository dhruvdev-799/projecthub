/* eslint-disable @typescript-eslint/no-floating-promises */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { customAxios } from 'lib/axios';
import { refetchUserOnError } from 'utils/refetchUserOnError';

import { MemberRole } from './members';

export type InvitationStatus = 'pending' | 'expired' | 'accepted' | 'revoked';

export type Invitation = {
  _id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: MemberRole;
  position?: string;
  projects: string[];
  status: InvitationStatus;
  expiresAt: string;
  lastSentAt: string;
  sendCount: number;
  acceptedAt?: string;
  revokedAt?: string;
  createdAt: string;
};

export type InviteMemberInput = {
  firstName: string;
  lastName: string;
  email: string;
  role: MemberRole;
  position?: string;
  projectIds?: string[];
};

/** devInviteLink is only returned by development servers. */
export type InvitationSent = {
  invitation: Invitation;
  devInviteLink?: string;
};

const invitationsKey = (orgId: string | undefined) => [
  'org',
  orgId,
  'invitations',
];

export const useInvitations = (orgId: string | undefined, enabled = true) => {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: invitationsKey(orgId),
    queryFn: async () => {
      const { data } = await customAxios.get<Invitation[]>(
        `/organizations/${orgId as string}/invitations`
      );
      return data;
    },
    enabled: Boolean(orgId) && enabled,
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

const useInvitationMutation = <TInput, TResult>(
  orgId: string | undefined,
  request: (input: TInput) => Promise<TResult>
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: invitationsKey(orgId) });
    },
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

export const useInviteMember = (orgId: string | undefined) =>
  useInvitationMutation(orgId, async (input: InviteMemberInput) => {
    const { data } = await customAxios.post<InvitationSent>(
      `/organizations/${orgId as string}/invitations`,
      input
    );
    return data;
  });

export const useResendInvitation = (orgId: string | undefined) =>
  useInvitationMutation(orgId, async (invitationId: string) => {
    const { data } = await customAxios.post<InvitationSent>(
      `/organizations/${orgId as string}/invitations/${invitationId}/resend`
    );
    return data;
  });

export const useRevokeInvitation = (orgId: string | undefined) =>
  useInvitationMutation(orgId, async (invitationId: string) => {
    const { data } = await customAxios.delete<Invitation>(
      `/organizations/${orgId as string}/invitations/${invitationId}`
    );
    return data;
  });
