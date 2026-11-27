/* eslint-disable @typescript-eslint/no-floating-promises */
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { customAxios } from 'lib/axios';
import { Project, User } from 'types';
import { refetchUserOnError } from 'utils/refetchUserOnError';

export type MemberRole = NonNullable<User['role']>;

export type AddMemberInput = {
  email: string;
  role: MemberRole;
  position: string;
};

export type AddMemberResult = {
  status: 'added';
  user: User;
};

const useRefreshOrg = (orgId: string | undefined) => {
  const queryClient = useQueryClient();
  return () => {
    if (!orgId) return;
    queryClient.invalidateQueries({ queryKey: ['org', orgId] });
  };
};

export const useAddMember = (orgId: string | undefined) => {
  const refresh = useRefreshOrg(orgId);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: AddMemberInput) => {
      const { data } = await customAxios.post<AddMemberResult>(
        `/organizations/${orgId as string}/members`,
        input
      );
      return data;
    },
    onSuccess: refresh,
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

export const useUpdateMember = (orgId: string | undefined) => {
  const refresh = useRefreshOrg(orgId);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      changes,
    }: {
      userId: string;
      changes: { role?: MemberRole; position?: string };
    }) => {
      const { data } = await customAxios.patch<User>(
        `/organizations/${orgId as string}/members/${userId}`,
        changes
      );
      return data;
    },
    onSuccess: () => {
      refresh();
      // The signed-in user's own role may have changed
      queryClient.invalidateQueries({ queryKey: ['auth-user'] });
    },
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

export type RemoveMemberResult = {
  removedUserId: string;
  projectsUpdated: number;
  issuesUnassigned: number;
};

export const useRemoveMember = (orgId: string | undefined) => {
  const refresh = useRefreshOrg(orgId);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { data } = await customAxios.delete<RemoveMemberResult>(
        `/organizations/${orgId as string}/members/${userId}`
      );
      return data;
    },
    onSuccess: () => {
      refresh();
      // Project member lists and assignees changed
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (orgId) queryClient.invalidateQueries({ queryKey: ['org', orgId] });
    },
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

export const useSetProjectMembers = (orgId: string | undefined) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      projectId,
      members,
    }: {
      projectId: string;
      members: string[];
    }) => {
      const { data } = await customAxios.put<{
        project: Project;
        issuesUnassigned: number;
      }>(`/projects/${projectId}/members`, { members });
      return data;
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(['projects', variables.projectId], data.project);
      if (orgId) {
        queryClient.invalidateQueries({ queryKey: ['org', orgId, 'projects'] });
      }
    },
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};
