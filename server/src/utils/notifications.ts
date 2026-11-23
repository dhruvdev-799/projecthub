import { HydratedDocument, Types } from 'mongoose';

import Comment, { IComment } from 'models/comments';
import { IIssue } from 'models/issues';
import Notification, {
  INotification,
  NotificationType,
} from 'models/notifications';
import { IUser } from 'models/users';

type Id = Types.ObjectId | string | null | undefined;

type Actor = Pick<HydratedDocument<IUser>, '_id' | 'firstName' | 'lastName'>;

type IssueLike = Pick<
  HydratedDocument<IIssue>,
  '_id' | 'project' | 'title' | 'assignee' | 'reporter' | 'expireAt'
> & { updatedAt?: Date };

/** Unique, non-empty IDs, excluding the user who performed the action. */
export const uniqueRecipients = (ids: Id[], actorId: Id): string[] => {
  const actor = actorId?.toString();
  return Array.from(
    new Set(
      ids
        .filter((id): id is Types.ObjectId | string => Boolean(id))
        .map((id) => id.toString())
    )
  ).filter((id) => id !== actor);
};

/** The new assignee, unless they assigned themselves or nothing changed. */
export const getAssignmentRecipients = (
  previousAssignee: Id,
  newAssignee: Id,
  actorId: Id
) => {
  if (!newAssignee) return [];
  if (
    previousAssignee &&
    previousAssignee.toString() === newAssignee.toString()
  ) {
    return [];
  }
  return uniqueRecipients([newAssignee], actorId);
};

/** Assignee and reporter are told when an issue moves column. */
export const getStatusChangeRecipients = (
  issue: Pick<IssueLike, 'assignee' | 'reporter'>,
  actorId: Id
) => uniqueRecipients([issue.assignee, issue.reporter], actorId);

/** Assignee, reporter and everyone who has commented on the issue. */
export const getCommentRecipients = (
  issue: Pick<IssueLike, 'assignee' | 'reporter'>,
  commenterIds: Id[],
  actorId: Id
) =>
  uniqueRecipients([issue.assignee, issue.reporter, ...commenterIds], actorId);

const actorName = (actor: Actor) => `${actor.firstName} ${actor.lastName}`;

const truncate = (text: string, max: number) => {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
};

export const buildMessage = (
  type: NotificationType,
  actor: Actor,
  issueTitle: string,
  detail?: string
) => {
  const title = `“${truncate(issueTitle, 80)}”`;
  switch (type) {
    case 'issue_assigned':
      return `${actorName(actor)} assigned you ${title}`;
    case 'issue_status_changed':
      return `${actorName(actor)} moved ${title} to ${
        detail ?? 'a new column'
      }`;
    case 'issue_commented':
      return `${actorName(actor)} commented on ${title}${
        detail ? `: ${truncate(detail, 120)}` : ''
      }`;
    default:
      return `${actorName(actor)} updated ${title}`;
  }
};

const isDuplicateKeyError = (err: unknown) => {
  const error = err as { code?: number; writeErrors?: { code?: number }[] };
  return (
    error.code === 11000 ||
    Boolean(error.writeErrors?.every((writeError) => writeError.code === 11000))
  );
};

/**
 * Stores notifications. Duplicate events (same recipient + eventKey) are
 * ignored. Failures are logged but never undo the action that triggered them.
 */
export const createNotifications = async (
  docs: Omit<INotification, 'read' | 'createdAt'>[]
) => {
  if (docs.length === 0) return;
  try {
    await Notification.insertMany(
      docs.map((doc) => ({ ...doc, read: false })),
      { ordered: false }
    );
  } catch (err) {
    if (!isDuplicateKeyError(err)) {
      console.log('Failed to create notifications', err);
    }
  }
};

const baseDoc = (
  issue: IssueLike,
  actor: Actor,
  type: NotificationType,
  message: string,
  eventKey: string
) => ({
  actor: actor._id,
  type,
  issue: issue._id,
  project: issue.project,
  issueTitle: issue.title,
  message,
  eventKey,
  expireAt: issue.expireAt,
});

const eventTime = (issue: IssueLike) =>
  (issue.updatedAt ?? new Date()).getTime();

export const notifyIssueAssigned = async ({
  issue,
  previousAssignee,
  actor,
}: {
  issue: IssueLike;
  previousAssignee: Id;
  actor: Actor;
}) => {
  const recipients = getAssignmentRecipients(
    previousAssignee,
    issue.assignee,
    actor._id
  );
  const message = buildMessage('issue_assigned', actor, issue.title);
  await createNotifications(
    recipients.map((recipient) => ({
      ...baseDoc(
        issue,
        actor,
        'issue_assigned',
        message,
        `assigned:${issue._id.toString()}:${recipient}:${eventTime(issue)}`
      ),
      recipient: new Types.ObjectId(recipient),
    }))
  );
};

export const notifyIssueStatusChanged = async ({
  issue,
  columnName,
  actor,
}: {
  issue: IssueLike;
  columnName: string;
  actor: Actor;
}) => {
  const recipients = getStatusChangeRecipients(issue, actor._id);
  const message = buildMessage(
    'issue_status_changed',
    actor,
    issue.title,
    columnName
  );
  await createNotifications(
    recipients.map((recipient) => ({
      ...baseDoc(
        issue,
        actor,
        'issue_status_changed',
        message,
        `status:${issue._id.toString()}:${columnName.toLowerCase()}:${eventTime(
          issue
        )}`
      ),
      recipient: new Types.ObjectId(recipient),
    }))
  );
};

export const notifyIssueComment = async ({
  issue,
  comment,
  actor,
}: {
  issue: IssueLike;
  comment: Pick<HydratedDocument<IComment>, '_id' | 'body'>;
  actor: Actor;
}) => {
  const commenterIds = await Comment.distinct('author', { issue: issue._id });
  const recipients = getCommentRecipients(
    issue,
    commenterIds as Types.ObjectId[],
    actor._id
  );
  const message = buildMessage(
    'issue_commented',
    actor,
    issue.title,
    comment.body
  );
  await createNotifications(
    recipients.map((recipient) => ({
      ...baseDoc(
        issue,
        actor,
        'issue_commented',
        message,
        `comment:${comment._id.toString()}`
      ),
      recipient: new Types.ObjectId(recipient),
    }))
  );
};
