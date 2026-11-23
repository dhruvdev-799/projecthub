import { model, Schema, Types } from 'mongoose';

export const NOTIFICATION_TYPES = [
  'issue_assigned',
  'issue_commented',
  'issue_status_changed',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface INotification {
  recipient: Types.ObjectId;
  actor: Types.ObjectId;
  type: NotificationType;
  issue: Types.ObjectId;
  project: Types.ObjectId;
  // Snapshot so the history still reads well if the issue is renamed
  issueTitle: string;
  message: string;
  read: boolean;
  readAt?: Date;
  // Identifies the underlying event; unique per recipient to prevent duplicates
  eventKey: string;
  createdAt?: Date;
  expireAt?: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipient: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    actor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      required: true,
      enum: NOTIFICATION_TYPES,
    },
    issue: {
      type: Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
    },
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    issueTitle: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    read: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
    },
    eventKey: {
      type: String,
      required: true,
    },
    expireAt: {
      type: Date,
      expires: 0,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ recipient: 1, eventKey: 1 }, { unique: true });
notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, read: 1 });

const Notification = model<INotification>('Notification', notificationSchema);

export default Notification;
