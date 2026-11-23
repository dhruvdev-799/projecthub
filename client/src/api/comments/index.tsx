/* eslint-disable @typescript-eslint/no-floating-promises */
import { showNotification } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { ExclamationMark } from 'tabler-icons-react';

import { customAxios } from 'lib/axios';
import { IssueComment } from 'types';
import { getApiErrorMessage } from 'utils/columns';
import { refetchUserOnError } from 'utils/refetchUserOnError';

export const commentsKey = (issueId: string) => ['issues', issueId, 'comments'];

export const useGetComments = (issueId: string) => {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: commentsKey(issueId),
    queryFn: async ({ signal }) => {
      const { data } = await customAxios.get<IssueComment[]>(
        `/issues/${issueId}/comments`,
        { signal }
      );
      return data;
    },
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

const showError = (err: unknown, fallback: string) =>
  showNotification({
    title: 'Error',
    message: getApiErrorMessage(err, fallback),
    color: 'red',
    icon: <ExclamationMark />,
  });

export const useCreateComment = (issueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => {
      const { data } = await customAxios.post<IssueComment>(
        `/issues/${issueId}/comments`,
        { body }
      );
      return data;
    },
    onSuccess: (comment) => {
      queryClient.setQueryData<IssueComment[]>(commentsKey(issueId), (old) =>
        old ? [...old, comment] : [comment]
      );
    },
    onError: (err) => {
      showError(err, 'Failed to post comment. Please try again.');
      refetchUserOnError(err, queryClient);
    },
  });
};

export const useUpdateComment = (issueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      commentId,
      body,
    }: {
      commentId: string;
      body: string;
    }) => {
      const { data } = await customAxios.patch<IssueComment>(
        `/issues/${issueId}/comments/${commentId}`,
        { body }
      );
      return data;
    },
    onSuccess: (comment) => {
      queryClient.setQueryData<IssueComment[]>(commentsKey(issueId), (old) =>
        old?.map((item) => (item._id === comment._id ? comment : item))
      );
    },
    onError: (err) => {
      showError(err, 'Failed to update comment. Please try again.');
      refetchUserOnError(err, queryClient);
    },
  });
};

export const useDeleteComment = (issueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (commentId: string) => {
      await customAxios.delete(`/issues/${issueId}/comments/${commentId}`);
      return commentId;
    },
    onSuccess: (commentId) => {
      queryClient.setQueryData<IssueComment[]>(commentsKey(issueId), (old) =>
        old?.filter((item) => item._id !== commentId)
      );
    },
    onError: (err) => {
      showError(err, 'Failed to delete comment. Please try again.');
      refetchUserOnError(err, queryClient);
    },
  });
};
