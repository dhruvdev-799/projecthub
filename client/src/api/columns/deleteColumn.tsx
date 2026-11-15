/* eslint-disable @typescript-eslint/no-floating-promises */
import { showNotification } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { Check, ExclamationMark } from 'tabler-icons-react';

import { customAxios } from 'lib/axios';
import { Project } from 'types';
import { getApiErrorMessage } from 'utils/columns';
import { refetchUserOnError } from 'utils/refetchUserOnError';

type DeleteColumnData = {
  projectId: string;
  columnId: string;
  columnName: string;
  // Column that receives the deleted column's issues (required if non-empty)
  moveTo?: string;
};

const deleteColumn = async ({
  projectId,
  columnId,
  moveTo,
}: DeleteColumnData): Promise<Project> => {
  const { data } = await customAxios.delete<Project>(
    `/projects/${projectId}/columns/${columnId}`,
    { params: moveTo ? { moveTo } : undefined }
  );
  return data;
};

export const useDeleteColumn = (orgId: string | undefined) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteColumn,
    onSuccess: (data, variables) => {
      queryClient.setQueryData(['projects', variables.projectId], data);
      // Moved issues have a new status
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      if (orgId) {
        queryClient.invalidateQueries({ queryKey: ['org', orgId, 'projects'] });
      }
      showNotification({
        title: 'Success',
        message: `Deleted column: ${variables.columnName}`,
        color: 'teal',
        icon: <Check />,
      });
    },
    onError: (err) => {
      showNotification({
        title: 'Error',
        message: getApiErrorMessage(err, 'Failed to delete column.'),
        color: 'red',
        icon: <ExclamationMark />,
      });
      refetchUserOnError(err, queryClient);
    },
  });
};
