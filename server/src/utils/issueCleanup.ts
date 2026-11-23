import { Types } from 'mongoose';

import Attachment from 'models/attachments';
import Comment from 'models/comments';
import Notification from 'models/notifications';
import { getStorage } from 'storage';

/**
 * Removes data that belongs to deleted issues (comments, notifications and
 * attachment files) so nothing is left orphaned.
 */
export const removeIssueRelatedData = async (issueIds: Types.ObjectId[]) => {
  if (issueIds.length === 0) return;
  const attachments = await Attachment.find({ issue: { $in: issueIds } })
    .select('storageKey')
    .lean();
  await Promise.all([
    Comment.deleteMany({ issue: { $in: issueIds } }),
    Notification.deleteMany({ issue: { $in: issueIds } }),
    Attachment.deleteMany({ issue: { $in: issueIds } }),
  ]);
  const storage = getStorage();
  await Promise.all(
    attachments.map((attachment) =>
      storage.remove(attachment.storageKey).catch(() => undefined)
    )
  );
};

/**
 * Deletes stored files with no Attachment record (for example after demo
 * data expires via its TTL index). Files younger than `minAgeMs` are kept so
 * uploads in progress are never removed.
 */
export const sweepOrphanedFiles = async (minAgeMs = 60 * 60 * 1000) => {
  const storage = getStorage();
  if (!storage.list) return 0;
  const files = await storage.list();
  const cutoff = Date.now() - minAgeMs;
  const candidates = files.filter((file) => file.modifiedAt.getTime() < cutoff);
  if (candidates.length === 0) return 0;
  const known = new Set(
    (
      await Attachment.find({
        storageKey: { $in: candidates.map((file) => file.key) },
      })
        .select('storageKey')
        .lean()
    ).map((attachment) => attachment.storageKey)
  );
  const orphans = candidates.filter((file) => !known.has(file.key));
  await Promise.all(orphans.map((file) => storage.remove(file.key)));
  return orphans.length;
};
