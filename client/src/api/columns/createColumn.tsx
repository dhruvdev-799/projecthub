/* eslint-disable @typescript-eslint/no-floating-promises */
import { showNotification } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { Check, ExclamationMark } from 'tabler-icons-react';

import { customAxios } from 'lib/axios';
import { Project } from 'types';
import { getApiErrorMessage } from 'utils/columns';
import { refetchUserOnError } from 'utils/refetchUserOnError';

type CreateColumnData = {
  projectId: string;
  name: string;
};

const createColumn = async ({
  projectId,
  name,
}: CreateColumnData): Promise<Project> => {
  const { data } = await customAxios.post<Project>(
    `/projects/${projectId}/columns`,
    { name }
  );
  return data;
};

export const useCreateColumn = (orgId: string | undefined) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createColumn,
    onSuccess: (data, variables) => {
      queryClient.setQueryData(['projects', variables.projectId], data);
      if (orgId) {
        queryClient.invalidateQueries({ queryKey: ['org', orgId, 'projects'] });
      }
      showNotification({
        title: 'Success',
        message: `Created column: ${data.columns.at(-1)?.name ?? variables.name}`,
        color: 'teal',
        icon: <Check />,
      });
    },
    onError: (err) => {
      showNotification({
        title: 'Error',
        message: getApiErrorMessage(err, 'Failed to create column.'),
        color: 'red',
        icon: <ExclamationMark />,
      });
      refetchUserOnError(err, queryClient);
    },
  });
};
