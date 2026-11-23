import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { customAxios } from 'lib/axios';
import { AppNotification } from 'types';
import { refetchUserOnError } from 'utils/refetchUserOnError';

export type NotificationFilter = 'all' | 'unread';

type NotificationPage = {
  data: AppNotification[];
  unreadCount: number;
  nextCursor: string | null;
};

// How often the unread count is refreshed while the app is open
export const NOTIFICATION_POLL_MS = 30000;

export const notificationKeys = {
  all: ['notifications'] as const,
  unread: ['notifications', 'unread-count'] as const,
  list: (filter: NotificationFilter, limit: number) =>
    ['notifications', 'list', filter, limit] as const,
};

export const fetchNotifications = async (
  filter: NotificationFilter,
  limit: number,
  before?: string
) => {
  const params = new URLSearchParams({ filter, limit: String(limit) });
  if (before) params.set('before', before);
  const { data } = await customAxios.get<NotificationPage>(
    `/notifications?${params.toString()}`
  );
  return data;
};

export const useUnreadNotificationCount = () => {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: notificationKeys.unread,
    queryFn: async () => {
      const { data } = await customAxios.get<{ count: number }>(
        '/notifications/unread-count'
      );
      return data.count;
    },
    refetchInterval: NOTIFICATION_POLL_MS,
    refetchOnWindowFocus: true,
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

export const useNotifications = (
  filter: NotificationFilter,
  limit = 20,
  enabled = true
) => {
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: notificationKeys.list(filter, limit),
    queryFn: ({ pageParam }) =>
      fetchNotifications(filter, limit, pageParam as string | undefined),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
    refetchInterval: enabled ? NOTIFICATION_POLL_MS : false,
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

const useRefreshNotifications = () => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: notificationKeys.all });
};

export const useMarkNotificationRead = () => {
  const refresh = useRefreshNotifications();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (notificationId: string) => {
      const { data } = await customAxios.patch<AppNotification>(
        `/notifications/${notificationId}/read`
      );
      return data;
    },
    onSuccess: () => refresh(),
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

export const useMarkAllNotificationsRead = () => {
  const refresh = useRefreshNotifications();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await customAxios.patch<{ updated: number }>(
        '/notifications/read-all'
      );
      return data;
    },
    onSuccess: () => refresh(),
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};
