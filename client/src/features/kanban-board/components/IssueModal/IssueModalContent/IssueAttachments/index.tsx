import {
  ActionIcon,
  Button,
  FileButton,
  Group,
  Progress,
  Skeleton,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import React, { useState } from 'react';
import {
  Download,
  ExclamationMark,
  File as FileIcon,
  Paperclip,
  Trash,
  Upload,
} from 'tabler-icons-react';

import {
  downloadAttachment,
  useDeleteAttachment,
  useGetAttachments,
  useUploadAttachment,
} from 'api/attachments';
import EmptyState from 'components/EmptyState';
import { IssueAttachment } from 'types';
import {
  ALLOWED_ATTACHMENT_EXTENSIONS,
  formatFileSize,
  MAX_ATTACHMENT_BYTES,
  validateAttachmentFile,
} from 'utils/attachments';
import { getApiErrorMessage } from 'utils/columns';
import { formatDateTime, fromNow } from 'utils/relativeTime';

import styles from './IssueAttachments.module.css';

type UploadState = {
  id: string;
  name: string;
  progress: number;
  error?: string;
};

function AttachmentRow({
  attachment,
  issueId,
}: {
  attachment: IssueAttachment;
  issueId: string;
}) {
  const deleteAttachment = useDeleteAttachment(issueId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await downloadAttachment(issueId, attachment);
    } catch (err) {
      showNotification({
        title: 'Download failed',
        message: getApiErrorMessage(err, 'The file could not be downloaded.'),
        color: 'red',
        icon: <ExclamationMark />,
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const uploader = attachment.uploader
    ? `${attachment.uploader.firstName} ${attachment.uploader.lastName}`
    : 'Deleted user';

  return (
    <li className={styles.row}>
      <FileIcon size={20} className={styles.icon} aria-hidden="true" />
      <div className={styles.details}>
        <button
          type="button"
          className={styles.name}
          onClick={handleDownload}
          title={`Download ${attachment.fileName}`}
        >
          {attachment.fileName}
        </button>
        <Text size="xs" color="dimmed">
          {`${attachment.extension
            .replace('.', '')
            .toUpperCase()} · ${formatFileSize(
            attachment.size
          )} · ${uploader} · `}
          <Tooltip label={formatDateTime(attachment.createdAt)} withArrow>
            <time dateTime={attachment.createdAt}>
              {fromNow(attachment.createdAt)}
            </time>
          </Tooltip>
        </Text>
        {confirmDelete && (
          <Group spacing="xs" mt={6} role="alert">
            <Text size="sm">Remove this file?</Text>
            <Button
              size="xs"
              variant="default"
              onClick={() => setConfirmDelete(false)}
              disabled={deleteAttachment.isLoading}
            >
              Cancel
            </Button>
            <Button
              size="xs"
              color="red.8"
              loading={deleteAttachment.isLoading}
              onClick={() => deleteAttachment.mutate(attachment._id)}
            >
              Remove
            </Button>
          </Group>
        )}
      </div>
      <Group spacing={4} noWrap>
        <ActionIcon
          aria-label={`Download ${attachment.fileName}`}
          onClick={handleDownload}
          loading={isDownloading}
        >
          <Download size={18} />
        </ActionIcon>
        {attachment.canDelete && (
          <ActionIcon
            aria-label={`Remove ${attachment.fileName}`}
            color="red"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash size={18} />
          </ActionIcon>
        )}
      </Group>
    </li>
  );
}

/** Files attached to an issue, with upload, download and removal. */
function IssueAttachments({ issueId }: { issueId: string }) {
  const {
    data: attachments,
    isLoading,
    isError,
    refetch,
  } = useGetAttachments(issueId);
  const uploadAttachment = useUploadAttachment(issueId);
  const [uploads, setUploads] = useState<UploadState[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const updateUpload = (id: string, change: Partial<UploadState>) =>
    setUploads((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...change } : item))
    );

  const uploadFiles = async (files: File[]) => {
    // Uploads run one at a time so progress is easy to follow
    // eslint-disable-next-line no-restricted-syntax
    for (const file of files) {
      const id = `${file.name}-${Date.now()}-${Math.random()}`;
      const validationError = validateAttachmentFile(file);
      setUploads((prev) => [
        ...prev,
        {
          id,
          name: file.name,
          progress: 0,
          error: validationError ?? undefined,
        },
      ]);
      // eslint-disable-next-line no-continue
      if (validationError) continue;
      try {
        // eslint-disable-next-line no-await-in-loop
        await uploadAttachment.mutateAsync({
          file,
          onProgress: (progress) => updateUpload(id, { progress }),
        });
        setUploads((prev) => prev.filter((item) => item.id !== id));
      } catch (err) {
        updateUpload(id, {
          error: getApiErrorMessage(err, `${file.name} could not be uploaded`),
        });
      }
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    uploadFiles(Array.from(event.dataTransfer.files));
  };

  return (
    <section aria-label="Attachments" className={styles.section}>
      <div
        className={`${styles.dropzone} ${isDragging ? styles.dragging : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <Upload size={20} aria-hidden="true" />
        <div className={styles.dropText}>
          <Text size="sm" weight={600}>
            Drag files here or
          </Text>
          <Text size="xs" color="dimmed">
            {`${ALLOWED_ATTACHMENT_EXTENSIONS.map((ext) =>
              ext.replace('.', '').toUpperCase()
            ).join(', ')} · up to ${formatFileSize(MAX_ATTACHMENT_BYTES)}`}
          </Text>
        </div>
        <FileButton
          multiple
          accept={ALLOWED_ATTACHMENT_EXTENSIONS.join(',')}
          onChange={(files: File[]) => {
            // eslint-disable-next-line @typescript-eslint/no-floating-promises
            uploadFiles(files);
          }}
        >
          {(props) => (
            <Button
              {...props}
              size="xs"
              variant="light"
              leftIcon={<Paperclip size={14} />}
            >
              Browse files
            </Button>
          )}
        </FileButton>
      </div>

      {uploads.length > 0 && (
        <ul className={styles.list} aria-label="Uploads">
          {uploads.map((item) => (
            <li key={item.id} className={styles.upload}>
              <Group position="apart" noWrap spacing="xs">
                <Text size="sm" className={styles.uploadName}>
                  {item.name}
                </Text>
                {item.error ? (
                  <ActionIcon
                    size="sm"
                    aria-label={`Dismiss ${item.name}`}
                    onClick={() =>
                      setUploads((prev) => prev.filter((u) => u.id !== item.id))
                    }
                  >
                    ×
                  </ActionIcon>
                ) : (
                  <Text size="xs" color="dimmed">{`${item.progress}%`}</Text>
                )}
              </Group>
              {item.error ? (
                <Text size="xs" color="red.8" role="alert">
                  {item.error}
                </Text>
              ) : (
                <Progress
                  value={item.progress}
                  size="sm"
                  mt={4}
                  aria-label={`Uploading ${item.name}`}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {isLoading && (
        <Stack spacing="sm" aria-label="Loading attachments">
          <Skeleton height={40} radius="sm" />
        </Stack>
      )}
      {isError && (
        <Group position="apart">
          <Text size="sm" color="red.8">
            Attachments could not be loaded.
          </Text>
          <Button size="xs" variant="light" onClick={() => refetch()}>
            Retry
          </Button>
        </Group>
      )}
      {attachments && attachments.length === 0 && uploads.length === 0 && (
        <EmptyState
          compact
          icon={<Paperclip size={24} />}
          title="No attachments"
          description="Attach screenshots, documents or logs that help explain this issue."
        />
      )}
      {attachments && attachments.length > 0 && (
        <ul className={styles.list}>
          {attachments.map((attachment) => (
            <AttachmentRow
              key={attachment._id}
              attachment={attachment}
              issueId={issueId}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

export default IssueAttachments;
