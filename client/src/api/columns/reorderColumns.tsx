/* eslint-disable @typescript-eslint/no-floating-promises */
import { showNotification } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { ExclamationMark } from 'tabler-icons-react';

import { customAxios } from 'lib/axios';
import { Project } from 'types';
import { getApiErrorMessage, reorderColumnsById } from 'utils/columns';
import { refetchUserOnError } from 'utils/refetchUserOnError';

type ReorderColumnsData = {
  columnIds: string[];
};

export const useReorderColumns = (
  projectId: string,
  orgId: string | undefined
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ columnIds }: ReorderColumnsData) => {
      const { data } = await customAxios.patch<Project>(
        `/projects/${projectId}/columns/order`,
        { columnIds }
      );
      return data;
    },
    // Optimistic update so the new order shows immediately
    onMutate: async ({ columnIds }) => {
      await queryClient.cancelQueries({ queryKey: ['projects', projectId] });

      const previousProjectData = queryClient.getQueryData<Project>([
        'projects',
        projectId,
      ]);

      queryClient.setQueryData<Project>(['projects', projectId], (old) =>
        old
          ? { ...old, columns: reorderColumnsById(old.columns, columnIds) }
          : old
      );

      return { previousProjectData };
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['projects', projectId], data);
      if (orgId) {
        queryClient.invalidateQueries({ queryKey: ['org', orgId, 'projects'] });
      }
    },
    onError: (err, __, context) => {
      queryClient.setQueryData(
        ['projects', projectId],
        context?.previousProjectData
      );
      showNotification({
        title: 'Error',
        message: getApiErrorMessage(
          err,
          'Failed to save the new column order. Please try again.'
        ),
        color: 'red',
        icon: <ExclamationMark />,
      });
      refetchUserOnError(err, queryClient);
    },
  });
};
