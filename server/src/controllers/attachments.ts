import { randomUUID } from 'crypto';

import { Request, Response } from 'express';
import { Types } from 'mongoose';

import { uploadConfig } from 'config/uploads';
import Attachment from 'models/attachments';
import { getStorage } from 'storage';
import {
  AuthUser,
  getIssueForMember,
  getRequestUser,
  isManager,
} from 'utils/access';
import { validateAttachment } from 'utils/attachmentValidation';
import { isValidObjectId } from 'utils/columns';
import { HttpError } from 'utils/httpError';

type AttachmentDoc = {
  _id: Types.ObjectId;
  issue: Types.ObjectId;
  fileName: string;
  mimeType: string;
  extension: string;
  size: number;
  createdAt?: Date;
  uploader: { _id: Types.ObjectId; firstName: string; lastName: string } | null;
};

// Only metadata is returned; storage keys and paths are never exposed
const toResponse = (attachment: AttachmentDoc, user: AuthUser) => ({
  _id: attachment._id,
  issue: attachment.issue,
  fileName: attachment.fileName,
  mimeType: attachment.mimeType,
  extension: attachment.extension,
  size: attachment.size,
  createdAt: attachment.createdAt,
  uploader: attachment.uploader
    ? {
        _id: attachment.uploader._id,
        firstName: attachment.uploader.firstName,
        lastName: attachment.uploader.lastName,
      }
    : null,
  canDelete:
    Boolean(attachment.uploader?._id.equals(user._id)) || isManager(user),
});

const UPLOADER_FIELDS = 'firstName lastName';

const findAttachment = async (issueId: string, attachmentId: string) => {
  if (!isValidObjectId(attachmentId)) {
    throw new HttpError(404, 'Attachment not found');
  }
  const attachment = await Attachment.findOne({
    _id: attachmentId,
    issue: issueId,
  });
  if (!attachment) throw new HttpError(404, 'Attachment not found');
  return attachment;
};

// GET /api/issues/:issueId/attachments
const getAttachments = async (
  req: Request<{ issueId: string }>,
  res: Response
) => {
  const user = getRequestUser(req);
  const { issue } = await getIssueForMember(req.params.issueId, user);
  const attachments = await Attachment.find({ issue: issue._id })
    .sort({ createdAt: 1 })
    .populate('uploader', UPLOADER_FIELDS)
    .lean<AttachmentDoc[]>();
  return res.json(attachments.map((a) => toResponse(a, user)));
};

// POST /api/issues/:issueId/attachments (multipart field "file")
const uploadAttachment = async (
  req: Request<{ issueId: string }>,
  res: Response
) => {
  const user = getRequestUser(req);
  const { issue } = await getIssueForMember(req.params.issueId, user);

  const { file } = req;
  if (!file) throw new HttpError(400, 'Choose a file to upload');

  const check = validateAttachment({
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    buffer: file.buffer,
    maxBytes: uploadConfig.maxAttachmentBytes,
  });
  if (!check.ok) throw new HttpError(check.status, check.message);

  const count = await Attachment.countDocuments({ issue: issue._id });
  if (count >= uploadConfig.maxAttachmentsPerIssue) {
    throw new HttpError(
      400,
      `An issue can have at most ${uploadConfig.maxAttachmentsPerIssue} attachments`
    );
  }

  // Random server-generated name; the original filename is never used on disk
  const storageKey = `${issue.project.toString()}/${issue._id.toString()}/${randomUUID()}${
    check.extension
  }`;
  const storage = getStorage();
  await storage.save(storageKey, file.buffer);

  try {
    const attachment = await Attachment.create({
      issue: issue._id,
      project: issue.project,
      uploader: user._id,
      fileName: check.displayName,
      storageKey,
      mimeType: check.mimeType,
      extension: check.extension,
      size: file.size,
      expireAt: issue.expireAt,
    });
    const populated = await attachment.populate('uploader', UPLOADER_FIELDS);
    return res
      .status(201)
      .json(toResponse(populated.toObject() as unknown as AttachmentDoc, user));
  } catch (err) {
    // Do not leave an orphaned file if the database write fails
    await storage.remove(storageKey).catch(() => undefined);
    throw err;
  }
};

/** RFC 6266 Content-Disposition with an ASCII fallback. */
const contentDisposition = (fileName: string) => {
  const fallback = fileName
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_');
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(
    fileName
  )}`;
};

// GET /api/issues/:issueId/attachments/:attachmentId/download
const downloadAttachment = async (
  req: Request<{ issueId: string; attachmentId: string }>,
  res: Response
) => {
  const user = getRequestUser(req);
  const { issue } = await getIssueForMember(req.params.issueId, user);
  const attachment = await findAttachment(
    issue._id.toString(),
    req.params.attachmentId
  );

  let stream;
  try {
    stream = await getStorage().read(attachment.storageKey);
  } catch {
    throw new HttpError(404, 'The file is no longer available');
  }

  res.setHeader('Content-Type', attachment.mimeType);
  res.setHeader('Content-Length', String(attachment.size));
  res.setHeader('Content-Disposition', contentDisposition(attachment.fileName));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  stream.on('error', () => res.destroy());
  stream.pipe(res);
};

// DELETE /api/issues/:issueId/attachments/:attachmentId
const deleteAttachment = async (
  req: Request<{ issueId: string; attachmentId: string }>,
  res: Response
) => {
  const user = getRequestUser(req);
  const { issue } = await getIssueForMember(req.params.issueId, user);
  const attachment = await findAttachment(
    issue._id.toString(),
    req.params.attachmentId
  );

  if (!attachment.uploader.equals(user._id) && !isManager(user)) {
    throw new HttpError(
      403,
      'Only the uploader, admins and project managers can remove this file'
    );
  }

  await attachment.deleteOne();
  await getStorage()
    .remove(attachment.storageKey)
    .catch((err) => console.log('Failed to remove stored file', err));
  return res.json({ _id: attachment._id });
};

export default {
  getAttachments,
  uploadAttachment,
  downloadAttachment,
  deleteAttachment,
};
