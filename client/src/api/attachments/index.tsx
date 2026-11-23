/* eslint-disable @typescript-eslint/no-floating-promises */
import { showNotification } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { Check, ExclamationMark } from 'tabler-icons-react';

import { customAxios } from 'lib/axios';
import { IssueAttachment } from 'types';
import { getApiErrorMessage } from 'utils/columns';
import { refetchUserOnError } from 'utils/refetchUserOnError';

export const attachmentsKey = (issueId: string) => [
  'issues',
  issueId,
  'attachments',
];

export const useGetAttachments = (issueId: string) => {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: attachmentsKey(issueId),
    queryFn: async ({ signal }) => {
      const { data } = await customAxios.get<IssueAttachment[]>(
        `/issues/${issueId}/attachments`,
        { signal }
      );
      return data;
    },
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

export const useUploadAttachment = (issueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      file,
      onProgress,
    }: {
      file: File;
      onProgress: (percent: number) => void;
    }) => {
      const form = new FormData();
      form.append('file', file);
      const { data } = await customAxios.post<IssueAttachment>(
        `/issues/${issueId}/attachments`,
        form,
        {
          onUploadProgress: (event) => {
            if (event.total) {
              onProgress(Math.round((event.loaded / event.total) * 100));
            }
          },
        }
      );
      return data;
    },
    onSuccess: (attachment) => {
      queryClient.setQueryData<IssueAttachment[]>(
        attachmentsKey(issueId),
        (old) => (old ? [...old, attachment] : [attachment])
      );
      showNotification({
        title: 'Uploaded',
        message: attachment.fileName,
        color: 'teal',
        icon: <Check />,
      });
    },
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

export const useDeleteAttachment = (issueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (attachmentId: string) => {
      await customAxios.delete(
        `/issues/${issueId}/attachments/${attachmentId}`
      );
      return attachmentId;
    },
    onSuccess: (attachmentId) => {
      queryClient.setQueryData<IssueAttachment[]>(
        attachmentsKey(issueId),
        (old) => old?.filter((item) => item._id !== attachmentId)
      );
    },
    onError: (err) => {
      showNotification({
        title: 'Error',
        message: getApiErrorMessage(err, 'Failed to remove the file.'),
        color: 'red',
        icon: <ExclamationMark />,
      });
      refetchUserOnError(err, queryClient);
    },
  });
};

/** Saves a Blob to the user's device under the given name. */
export const saveBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Downloads through the authenticated API (the token is sent as a header,
 * never placed in a URL), then saves the file.
 */
export const downloadAttachment = async (
  issueId: string,
  attachment: Pick<IssueAttachment, '_id' | 'fileName'>
) => {
  const { data } = await customAxios.get<Blob>(
    `/issues/${issueId}/attachments/${attachment._id}/download`,
    { responseType: 'blob' }
  );
  saveBlob(data, attachment.fileName);
};
