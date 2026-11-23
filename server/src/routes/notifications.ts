import express from 'express';

import notificationsController from 'controllers/notifications';
import { asyncHandler } from 'utils/httpError';

const router = express.Router();

// GET /api/notifications
router.get('/', asyncHandler(notificationsController.getNotifications));

// GET /api/notifications/unread-count
router.get(
  '/unread-count',
  asyncHandler(notificationsController.getUnreadCount)
);

// PATCH /api/notifications/read-all
router.patch('/read-all', asyncHandler(notificationsController.markAllAsRead));

// PATCH /api/notifications/:notificationId/read
router.patch(
  '/:notificationId/read',
  asyncHandler(notificationsController.markAsRead)
);

export default router;
