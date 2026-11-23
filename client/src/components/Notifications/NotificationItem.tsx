import { Text, ThemeIcon, Tooltip, UnstyledButton } from '@mantine/core';
import React from 'react';
import { ArrowsRightLeft, MessageCircle, UserPlus } from 'tabler-icons-react';

import { AppNotification, NotificationType } from 'types';
import { formatDateTime, fromNow } from 'utils/relativeTime';

import styles from './Notifications.module.css';

const typeIcons: Record<NotificationType, React.ReactNode> = {
  issue_assigned: <UserPlus size={16} />,
  issue_commented: <MessageCircle size={16} />,
  issue_status_changed: <ArrowsRightLeft size={16} />,
};

const typeColors: Record<NotificationType, string> = {
  issue_assigned: 'violet',
  issue_commented: 'blue',
  issue_status_changed: 'teal',
};

export const typeLabels: Record<NotificationType, string> = {
  issue_assigned: 'Assignment',
  issue_commented: 'Comment',
  issue_status_changed: 'Status change',
};

type NotificationItemProps = {
  notification: AppNotification;
  onOpen: (notification: AppNotification) => void;
};

/** One notification row; unread items are highlighted with a dot. */
function NotificationItem({ notification, onOpen }: NotificationItemProps) {
  return (
    <UnstyledButton
      className={`${styles.item} ${notification.read ? '' : styles.unread}`}
      onClick={() => onOpen(notification)}
      aria-label={`${notification.read ? '' : 'Unread: '}${
        notification.message
      }`}
    >
      <ThemeIcon
        variant="light"
        color={typeColors[notification.type]}
        radius="xl"
        size={30}
        aria-hidden="true"
      >
        {typeIcons[notification.type]}
      </ThemeIcon>
      <div className={styles.text}>
        <Text size="sm" className={styles.message}>
          {notification.message}
        </Text>
        <Tooltip label={formatDateTime(notification.createdAt)} withArrow>
          <Text size="xs" color="dimmed" component="span">
            <time dateTime={notification.createdAt}>
              {`${typeLabels[notification.type]} · ${fromNow(
                notification.createdAt
              )}`}
            </time>
          </Text>
        </Tooltip>
      </div>
      {!notification.read && <span className={styles.dot} aria-hidden="true" />}
    </UnstyledButton>
  );
}

export default NotificationItem;
