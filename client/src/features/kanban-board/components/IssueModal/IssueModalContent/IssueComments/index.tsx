import {
  ActionIcon,
  Avatar,
  Button,
  Group,
  Loader,
  Menu,
  Skeleton,
  Stack,
  Text,
  Textarea,
  Tooltip,
} from '@mantine/core';
import { getHotkeyHandler } from '@mantine/hooks';
import React, { useState } from 'react';
import { Dots, Edit, MessageCircle, Trash } from 'tabler-icons-react';

import {
  useCreateComment,
  useDeleteComment,
  useGetComments,
  useUpdateComment,
} from 'api/comments';
import EmptyState from 'components/EmptyState';
import { IssueComment } from 'types';
import { getInitials } from 'utils/getInitials';
import { formatDateTime, fromNow } from 'utils/relativeTime';

import styles from './IssueComments.module.css';

export const COMMENT_MAX_LENGTH = 5000;

/** Returns an error message, or null if the comment can be posted. */
export const validateComment = (value: string) => {
  if (value.trim().length === 0) return 'Comment cannot be empty';
  if (value.trim().length > COMMENT_MAX_LENGTH) {
    return `Comment must be ${COMMENT_MAX_LENGTH} characters or fewer`;
  }
  return null;
};

type CommentEditorProps = {
  initialValue?: string;
  submitLabel: string;
  isSubmitting: boolean;
  onSubmit: (value: string, reset: () => void) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
  placeholder?: string;
};

function CommentEditor({
  initialValue = '',
  submitLabel,
  isSubmitting,
  onSubmit,
  onCancel,
  autoFocus,
  placeholder,
}: CommentEditorProps) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const validationError = validateComment(value);
    setError(validationError);
    if (validationError) return;
    onSubmit(value.trim(), () => setValue(''));
  };

  const remaining = COMMENT_MAX_LENGTH - value.length;

  return (
    <div>
      <Textarea
        aria-label={submitLabel === 'Save' ? 'Edit comment' : 'Write a comment'}
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          setValue(e.currentTarget.value);
          if (error) setError(null);
        }}
        autosize
        minRows={2}
        maxRows={10}
        autoFocus={autoFocus}
        error={error}
        disabled={isSubmitting}
        onKeyDown={getHotkeyHandler([['mod+Enter', submit]])}
      />
      <Group position="apart" mt={6} spacing="xs">
        <Text size="xs" color={remaining < 0 ? 'red' : 'dimmed'}>
          {remaining < 200
            ? `${remaining} characters left`
            : 'Ctrl/⌘ + Enter to submit'}
        </Text>
        <Group spacing="xs">
          {onCancel && (
            <Button
              variant="subtle"
              color="gray"
              size="xs"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
          )}
          <Button size="xs" onClick={submit} loading={isSubmitting}>
            {submitLabel}
          </Button>
        </Group>
      </Group>
    </div>
  );
}

type CommentItemProps = {
  comment: IssueComment;
  issueId: string;
};

function CommentItem({ comment, issueId }: CommentItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const updateComment = useUpdateComment(issueId);
  const deleteComment = useDeleteComment(issueId);

  const authorName = comment.author
    ? `${comment.author.firstName} ${comment.author.lastName}`
    : 'Deleted user';

  return (
    <li className={styles.comment} aria-label={`Comment by ${authorName}`}>
      <Avatar size={32} radius="xl" color="violet.7">
        {comment.author
          ? getInitials(comment.author.firstName, comment.author.lastName)
          : '?'}
      </Avatar>
      <div className={styles.content}>
        <Group spacing={6} noWrap className={styles.meta}>
          <Text size="sm" weight={700} className={styles.author}>
            {authorName}
          </Text>
          <Tooltip label={formatDateTime(comment.createdAt)} withArrow>
            <Text size="xs" color="dimmed" component="span">
              <time dateTime={comment.createdAt}>
                {fromNow(comment.createdAt)}
              </time>
            </Text>
          </Tooltip>
          {comment.editedAt && (
            <Tooltip
              label={`Edited ${formatDateTime(comment.editedAt)}`}
              withArrow
            >
              <Text size="xs" color="dimmed" component="span">
                (edited)
              </Text>
            </Tooltip>
          )}
          {(comment.canEdit || comment.canDelete) && !isEditing && (
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon
                  size="sm"
                  ml="auto"
                  aria-label={`Actions for comment by ${authorName}`}
                >
                  <Dots size={16} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                {comment.canEdit && (
                  <Menu.Item
                    icon={<Edit size={14} />}
                    onClick={() => setIsEditing(true)}
                  >
                    Edit
                  </Menu.Item>
                )}
                {comment.canDelete && (
                  <Menu.Item
                    icon={<Trash size={14} />}
                    color="red.8"
                    onClick={() => setConfirmDelete(true)}
                  >
                    Delete
                  </Menu.Item>
                )}
              </Menu.Dropdown>
            </Menu>
          )}
        </Group>
        {isEditing ? (
          <CommentEditor
            initialValue={comment.body}
            submitLabel="Save"
            autoFocus
            isSubmitting={updateComment.isLoading}
            onCancel={() => setIsEditing(false)}
            onSubmit={(body) =>
              updateComment.mutate(
                { commentId: comment._id, body },
                { onSuccess: () => setIsEditing(false) }
              )
            }
          />
        ) : (
          <Text size="sm" className={styles.body}>
            {comment.body}
          </Text>
        )}
        {confirmDelete && (
          <div className={styles.confirm} role="alert">
            <Text size="sm">Delete this comment? This cannot be undone.</Text>
            <Group spacing="xs">
              <Button
                size="xs"
                variant="default"
                onClick={() => setConfirmDelete(false)}
                disabled={deleteComment.isLoading}
              >
                Cancel
              </Button>
              <Button
                size="xs"
                color="red.8"
                loading={deleteComment.isLoading}
                onClick={() => deleteComment.mutate(comment._id)}
              >
                Delete
              </Button>
            </Group>
          </div>
        )}
      </div>
    </li>
  );
}

type IssueCommentsProps = {
  issueId: string;
};

/** Discussion thread for an issue, shown inside the issue details. */
function IssueComments({ issueId }: IssueCommentsProps) {
  const {
    data: comments,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useGetComments(issueId);
  const createComment = useCreateComment(issueId);

  return (
    <section aria-label="Comments" className={styles.section}>
      {isLoading && (
        <Stack spacing="sm" aria-label="Loading comments">
          <Skeleton height={48} radius="sm" />
          <Skeleton height={48} radius="sm" />
        </Stack>
      )}
      {isError && (
        <Group position="apart" className={styles.error}>
          <Text size="sm" color="red.8">
            Comments could not be loaded.
          </Text>
          <Button
            size="xs"
            variant="light"
            onClick={() => refetch()}
            loading={isFetching}
          >
            Retry
          </Button>
        </Group>
      )}
      {comments && comments.length === 0 && (
        <EmptyState
          compact
          icon={<MessageCircle size={24} />}
          title="No comments yet"
          description="Ask a question or share an update. The assignee and reporter will be notified."
        />
      )}
      {comments && comments.length > 0 && (
        <ul className={styles.list}>
          {comments.map((comment) => (
            <CommentItem
              key={comment._id}
              comment={comment}
              issueId={issueId}
            />
          ))}
        </ul>
      )}
      <div className={styles.new}>
        <CommentEditor
          submitLabel="Comment"
          placeholder="Write a comment…"
          isSubmitting={createComment.isLoading}
          onSubmit={(body, reset) =>
            createComment.mutate(body, { onSuccess: reset })
          }
        />
        {createComment.isLoading && <Loader size="xs" mt={4} />}
      </div>
    </section>
  );
}

export default IssueComments;
