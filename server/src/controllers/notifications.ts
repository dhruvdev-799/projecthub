import { Request, Response } from 'express';
import { Types } from 'mongoose';

import Notification from 'models/notifications';
import { getRequestUser } from 'utils/access';
import { isValidObjectId } from 'utils/columns';
import { HttpError } from 'utils/httpError';

const MAX_LIMIT = 50;

type PopulatedActor = {
  _id: Types.ObjectId;
  firstName: string;
  lastName: string;
} | null;

// GET /api/notifications?filter=unread|all&limit=20&before=<notificationId>
const getNotifications = async (req: Request, res: Response) => {
  const user = getRequestUser(req);
  const { filter, before } = req.query;
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), MAX_LIMIT);

  const query: Record<string, unknown> = { recipient: user._id };
  if (filter === 'unread') query.read = false;
  if (typeof before === 'string') {
    if (!isValidObjectId(before)) {
      throw new HttpError(400, 'Invalid cursor');
    }
    // ObjectIds increase over time, so they work as a stable cursor
    query._id = { $lt: new Types.ObjectId(before) };
  }

  const [items, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .populate<{ actor: PopulatedActor }>('actor', 'firstName lastName')
      .lean(),
    Notification.countDocuments({ recipient: user._id, read: false }),
  ]);

  const hasMore = items.length > limit;
  const data = items.slice(0, limit);

  return res.json({
    data,
    unreadCount,
    nextCursor: hasMore ? data[data.length - 1]._id : null,
  });
};

// GET /api/notifications/unread-count
const getUnreadCount = async (req: Request, res: Response) => {
  const user = getRequestUser(req);
  const count = await Notification.countDocuments({
    recipient: user._id,
    read: false,
  });
  return res.json({ count });
};

// PATCH /api/notifications/:notificationId/read
const markAsRead = async (
  req: Request<{ notificationId: string }>,
  res: Response
) => {
  const user = getRequestUser(req);
  const { notificationId } = req.params;
  if (!isValidObjectId(notificationId)) {
    throw new HttpError(404, 'Notification not found');
  }

  // Scoped to the recipient, so users can never touch others' notifications
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: user._id },
    [
      {
        $set: {
          read: true,
          readAt: { $ifNull: ['$readAt', '$$NOW'] },
        },
      },
    ],
    { new: true }
  ).lean();

  if (!notification) throw new HttpError(404, 'Notification not found');
  return res.json(notification);
};

// PATCH /api/notifications/read-all
const markAllAsRead = async (req: Request, res: Response) => {
  const user = getRequestUser(req);
  const result = await Notification.updateMany(
    { recipient: user._id, read: false },
    { $set: { read: true, readAt: new Date() } }
  );
  return res.json({ updated: result.modifiedCount });
};

export default {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
};
