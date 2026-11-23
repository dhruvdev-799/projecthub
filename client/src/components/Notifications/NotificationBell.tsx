import {
  ActionIcon,
  Anchor,
  Button,
  Divider,
  Group,
  Indicator,
  Popover,
  ScrollArea,
  Skeleton,
  Stack,
  Text,
} from '@mantine/core';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellOff, Checks } from 'tabler-icons-react';

import {
  useMarkAllNotificationsRead,
  useNotifications,
  useUnreadNotificationCount,
} from 'api/notifications';
import EmptyState from 'components/EmptyState';

import NotificationItem from './NotificationItem';
import styles from './Notifications.module.css';
import { useOpenNotification } from './useOpenNotification';

const PREVIEW_LIMIT = 8;

/** Header bell with unread count and a dropdown of recent notifications. */
function NotificationBell() {
  const [opened, setOpened] = useState(false);
  const { data: unreadCount = 0 } = useUnreadNotificationCount();
  const { data, isLoading, isError } = useNotifications(
    'all',
    PREVIEW_LIMIT,
    opened
  );
  const markAllRead = useMarkAllNotificationsRead();
  const openNotification = useOpenNotification(() => setOpened(false));

  const notifications = data?.pages[0]?.data ?? [];
  const label =
    unreadCount > 0
      ? `Notifications, ${unreadCount} unread`
      : 'Notifications, none unread';

  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-end"
      width={380}
      shadow="md"
      withinPortal
      trapFocus={false}
    >
      <Popover.Target>
        <Indicator
          label={unreadCount > 99 ? '99+' : unreadCount}
          size={18}
          color="red"
          offset={4}
          disabled={unreadCount === 0}
          inline
        >
          <ActionIcon
            size="lg"
            variant={opened ? 'light' : 'subtle'}
            color="dark"
            aria-label={label}
            aria-haspopup="dialog"
            aria-expanded={opened}
            onClick={() => setOpened((o) => !o)}
          >
            <Bell size={22} />
          </ActionIcon>
        </Indicator>
      </Popover.Target>
      <Popover.Dropdown p={0} className={styles.dropdown}>
        <Group position="apart" px="md" py="sm">
          <Text weight={700}>Notifications</Text>
          <Button
            size="xs"
            variant="subtle"
            leftIcon={<Checks size={14} />}
            disabled={unreadCount === 0}
            loading={markAllRead.isLoading}
            onClick={() => markAllRead.mutate()}
          >
            Mark all as read
          </Button>
        </Group>
        <Divider />
        <ScrollArea.Autosize maxHeight={420}>
          {isLoading && (
            <Stack p="md" spacing="sm" aria-label="Loading notifications">
              <Skeleton height={40} radius="sm" />
              <Skeleton height={40} radius="sm" />
            </Stack>
          )}
          {isError && (
            <Text size="sm" color="red.8" p="md">
              Notifications could not be loaded.
            </Text>
          )}
          {!isLoading && !isError && notifications.length === 0 && (
            <EmptyState
              compact
              icon={<BellOff size={24} />}
              title="You're all caught up"
              description="You'll be notified when you're assigned an issue, an issue you're on changes column, or someone comments."
            />
          )}
          {notifications.map((notification) => (
            <NotificationItem
              key={notification._id}
              notification={notification}
              onOpen={openNotification}
            />
          ))}
        </ScrollArea.Autosize>
        <Divider />
        <Anchor
          component={Link}
          to="/notifications"
          className={styles.footer}
          onClick={() => setOpened(false)}
        >
          View all notifications
        </Anchor>
      </Popover.Dropdown>
    </Popover>
  );
}

export default NotificationBell;
