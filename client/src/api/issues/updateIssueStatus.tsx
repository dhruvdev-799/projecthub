/* eslint-disable @typescript-eslint/no-floating-promises */
import { showNotification } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import jwt_decode, { JwtPayload } from 'jwt-decode';
import React from 'react';
import { ExclamationMark } from 'tabler-icons-react';

import { customAxios } from 'lib/axios';
import { Issue, Project } from 'types';
import { moveIssue } from 'utils/columns';
import { refetchUserOnError } from 'utils/refetchUserOnError';
import storage from 'utils/storage';

type UpdateIssueData = {
  issueId: string;
  sourceColumnId: string;
  sourceIndex: number;
  destinationColumnId: string;
  destinationIndex: number;
};

type Payload = JwtPayload & {
  _id: string;
};

const updateIssueStatus = async ({
  issueId,
  destinationColumnId,
  destinationIndex,
}: UpdateIssueData): Promise<Issue> => {
  const token = storage.getToken();
  if (!token) {
    return Promise.reject(new Error('No token found'));
  }

  const decoded = jwt_decode<Payload>(token);
  const userId = decoded._id;

  // The server works out the source column itself
  const { data } = await customAxios.patch<Issue>(`/issues/${issueId}/status`, {
    destinationColumnId,
    destinationIndex,
    userId,
  });
  return data;
};

export const useUpdateIssueStatus = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateIssueStatus,
    onMutate: async ({
      sourceColumnId,
      sourceIndex,
      destinationColumnId,
      destinationIndex,
    }) => {
      await queryClient.cancelQueries({
        queryKey: ['projects', projectId],
      });

      const previousProjectData = queryClient.getQueryData<Project>([
        'projects',
        projectId,
      ]);

      queryClient.setQueryData<Project>(['projects', projectId], (old) =>
        old
          ? {
              ...old,
              columns: moveIssue(
                old.columns,
                sourceColumnId,
                sourceIndex,
                destinationColumnId,
                destinationIndex
              ),
            }
          : old
      );

      return { previousProjectData };
    },

    onSuccess: (data, variables) => {
      queryClient.setQueryData(['issues', variables.issueId], data);
    },

    onError: (err, __, context) => {
      queryClient.setQueryData(
        ['projects', projectId],
        context?.previousProjectData
      );
      showNotification({
        title: 'Error',
        message: 'Update failed. Please try again later.',
        color: 'red',
        icon: <ExclamationMark />,
      });

      refetchUserOnError(err, queryClient);
    },

    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: ['projects', projectId],
      });
    },
  });
};
