/* eslint-disable @typescript-eslint/no-floating-promises */
import { showNotification } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { Check, ExclamationMark } from 'tabler-icons-react';

import { customAxios } from 'lib/axios';
import { Issue, Project } from 'types';
import { getApiErrorMessage, toIssueStatus } from 'utils/columns';
import { refetchUserOnError } from 'utils/refetchUserOnError';

type CreateIssueData = {
  project: string | undefined;
  title: string;
  type: 'task' | 'story' | 'bug';
  priority: 'low' | 'medium' | 'high';
  // Lowercased column name; columnId identifies the column precisely
  status: string;
  columnId?: string;
  reporter: string;
  description?: string;
  assignee?: string;
  dueDate?: Date;
  isDemo?: boolean;
};

const createIssue = async (issueData: CreateIssueData): Promise<Issue> => {
  if (typeof issueData.project === 'undefined') {
    return Promise.reject(new Error('Invalid projectId'));
  }

  const { data } = await customAxios.post<Issue>('/issues', issueData);
  return data;
};

export const useCreateIssue = (
  orgId: string | undefined,
  successCallback?: () => void
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createIssue,
    onSuccess: (data, variables) => {
      queryClient.setQueryData<Project>(
        ['projects', variables.project],
        (old) => {
          if (old) {
            return {
              ...old,
              columns: old.columns.map((column) => {
                const isTarget = variables.columnId
                  ? column._id === variables.columnId
                  : toIssueStatus(column.name) === data.status;
                return isTarget
                  ? { ...column, issues: [...column.issues, data] }
                  : column;
              }),
            };
          }

          return old;
        }
      );

      queryClient.setQueryData(['issues', data._id], data);

      if (successCallback) {
        successCallback();
      }

      showNotification({
        title: 'Success',
        message: `Created: ${data.title}`,
        color: 'teal',
        icon: <Check />,
      });

      if (orgId) {
        queryClient.invalidateQueries({
          queryKey: ['org', orgId, 'issues'],
        });
      }
    },
    onError: (err) => {
      showNotification({
        title: 'Error',
        message: getApiErrorMessage(
          err,
          'Failed to create issue. Please try again later.'
        ),
        color: 'red',
        icon: <ExclamationMark />,
      });

      refetchUserOnError(err, queryClient);
    },
  });
};
