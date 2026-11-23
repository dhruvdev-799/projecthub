import {
  Button,
  Card,
  Group,
  SegmentedControl,
  Skeleton,
  Stack,
} from '@mantine/core';
import React, { useState } from 'react';
import { BellOff, Checks } from 'tabler-icons-react';

import {
  NotificationFilter,
  useMarkAllNotificationsRead,
  useNotifications,
  useUnreadNotificationCount,
} from 'api/notifications';
import EmptyState from 'components/EmptyState';
import MainHeading from 'components/MainHeading';
import NotificationItem from 'components/Notifications/NotificationItem';
import { useOpenNotification } from 'components/Notifications/useOpenNotification';

/** Full notification history with unread filter and pagination. */
export function NotificationsPage() {
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const { data: unreadCount = 0 } = useUnreadNotificationCount();
  const {
    data,
    isLoading,
    isError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useNotifications(filter, 20);
  const markAllRead = useMarkAllNotificationsRead();
  const openNotification = useOpenNotification();

  const notifications = data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <>
      <MainHeading
        title="Notifications"
        description="Assignments, status changes and comments on issues you're involved in. Click a notification to open the issue."
        actions={
          <Button
            variant="default"
            leftIcon={<Checks size={16} />}
            disabled={unreadCount === 0}
            loading={markAllRead.isLoading}
            onClick={() => markAllRead.mutate()}
          >
            Mark all as read
          </Button>
        }
      />
      <Group mt="md" mb="sm">
        <SegmentedControl
          aria-label="Filter notifications"
          value={filter}
          onChange={(value) => setFilter(value as NotificationFilter)}
          data={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: `Unread (${unreadCount})` },
          ]}
        />
      </Group>
      <Card withBorder radius="md" p={0}>
        {isLoading && (
          <Stack p="md" spacing="sm" aria-label="Loading notifications">
            <Skeleton height={44} radius="sm" />
            <Skeleton height={44} radius="sm" />
            <Skeleton height={44} radius="sm" />
          </Stack>
        )}
        {isError && (
          <Group position="apart" p="md">
            <span>Notifications could not be loaded.</span>
            <Button size="xs" variant="light" onClick={() => refetch()}>
              Retry
            </Button>
          </Group>
        )}
        {!isLoading && !isError && notifications.length === 0 && (
          <EmptyState
            icon={<BellOff size={28} />}
            title={
              filter === 'unread'
                ? 'No unread notifications'
                : 'No notifications yet'
            }
            description="You'll be notified when you're assigned an issue, an issue you're on changes column, or someone comments on it."
          />
        )}
        {notifications.map((notification) => (
          <NotificationItem
            key={notification._id}
            notification={notification}
            onOpen={openNotification}
          />
        ))}
      </Card>
      {hasNextPage && (
        <Group position="center" mt="md">
          <Button
            variant="default"
            onClick={() => fetchNextPage()}
            loading={isFetchingNextPage}
          >
            Load older notifications
          </Button>
        </Group>
      )}
    </>
  );
}
