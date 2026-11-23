import { useNavigate } from 'react-router-dom';

import { useMarkNotificationRead } from 'api/notifications';
import { AppNotification } from 'types';

/** Marks a notification as read and opens the issue it refers to. */
export const useOpenNotification = (onOpened?: () => void) => {
  const navigate = useNavigate();
  const markRead = useMarkNotificationRead();

  return (notification: AppNotification) => {
    if (!notification.read) markRead.mutate(notification._id);
    onOpened?.();
    navigate(
      `/projects/${notification.project}?selectedIssue=${notification.issue}`
    );
  };
};
