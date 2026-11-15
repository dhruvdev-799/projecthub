/* eslint-disable @typescript-eslint/no-floating-promises */
import { showNotification } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { Check, ExclamationMark } from 'tabler-icons-react';

import { customAxios } from 'lib/axios';
import { Project } from 'types';
import { getApiErrorMessage } from 'utils/columns';
import { refetchUserOnError } from 'utils/refetchUserOnError';

type RenameColumnData = {
  projectId: string;
  columnId: string;
  name: string;
};

const renameColumn = async ({
  projectId,
  columnId,
  name,
}: RenameColumnData): Promise<Project> => {
  const { data } = await customAxios.patch<Project>(
    `/projects/${projectId}/columns/${columnId}`,
    { name }
  );
  return data;
};

export const useRenameColumn = (orgId: string | undefined) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: renameColumn,
    onSuccess: (data, variables) => {
      queryClient.setQueryData(['projects', variables.projectId], data);
      // Issue statuses were renamed too, so cached issues are stale
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      if (orgId) {
        queryClient.invalidateQueries({ queryKey: ['org', orgId, 'projects'] });
      }
      const renamed = data.columns.find((col) => col._id === variables.columnId);
      showNotification({
        title: 'Success',
        message: `Renamed column to: ${renamed?.name ?? variables.name}`,
        color: 'teal',
        icon: <Check />,
      });
    },
    onError: (err) => {
      showNotification({
        title: 'Error',
        message: getApiErrorMessage(err, 'Failed to rename column.'),
        color: 'red',
        icon: <ExclamationMark />,
      });
      refetchUserOnError(err, queryClient);
    },
  });
};
