import { Request, Response } from 'express';
import { Types } from 'mongoose';

import Comment from 'models/comments';
import {
  AuthUser,
  getIssueForMember,
  getRequestUser,
  isManager,
} from 'utils/access';
import { isValidObjectId } from 'utils/columns';
import { HttpError } from 'utils/httpError';
import { notifyIssueComment } from 'utils/notifications';

type PopulatedAuthor = {
  _id: Types.ObjectId;
  firstName: string;
  lastName: string;
};

type CommentDoc = {
  _id: Types.ObjectId;
  issue: Types.ObjectId;
  body: string;
  author: PopulatedAuthor | null;
  editedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
};

const AUTHOR_FIELDS = 'firstName lastName';

/** Shapes a comment for the client, including what this user may do. */
const toResponse = (comment: CommentDoc, user: AuthUser) => {
  const isAuthor = Boolean(comment.author?._id.equals(user._id));
  return {
    _id: comment._id,
    issue: comment.issue,
    body: comment.body,
    author: comment.author
      ? {
          _id: comment.author._id,
          firstName: comment.author.firstName,
          lastName: comment.author.lastName,
        }
      : null,
    editedAt: comment.editedAt,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    canEdit: isAuthor,
    canDelete: isAuthor || isManager(user),
  };
};

const findComment = async (issueId: string, commentId: string) => {
  if (!isValidObjectId(commentId)) {
    throw new HttpError(404, 'Comment not found');
  }
  const comment = await Comment.findOne({ _id: commentId, issue: issueId });
  if (!comment) throw new HttpError(404, 'Comment not found');
  return comment;
};

// GET /api/issues/:issueId/comments
const getComments = async (
  req: Request<{ issueId: string }>,
  res: Response
) => {
  const user = getRequestUser(req);
  const { issue } = await getIssueForMember(req.params.issueId, user);

  const comments = await Comment.find({ issue: issue._id })
    .sort({ createdAt: 1, _id: 1 })
    .populate<{ author: PopulatedAuthor | null }>('author', AUTHOR_FIELDS)
    .lean<CommentDoc[]>();

  return res.json(comments.map((comment) => toResponse(comment, user)));
};

// POST /api/issues/:issueId/comments
const createComment = async (
  req: Request<{ issueId: string }, unknown, { body: string }>,
  res: Response
) => {
  const user = getRequestUser(req);
  const { issue } = await getIssueForMember(req.params.issueId, user);

  const comment = await Comment.create({
    issue: issue._id,
    project: issue.project,
    author: user._id,
    body: req.body.body.trim(),
    expireAt: issue.expireAt,
  });

  // Notifications are only sent once the comment has been saved
  await notifyIssueComment({ issue, comment, actor: user });

  const populated = await comment.populate<{ author: PopulatedAuthor | null }>(
    'author',
    AUTHOR_FIELDS
  );
  return res
    .status(201)
    .json(toResponse(populated.toObject() as CommentDoc, user));
};

// PATCH /api/issues/:issueId/comments/:commentId (author only)
const updateComment = async (
  req: Request<
    { issueId: string; commentId: string },
    unknown,
    { body: string }
  >,
  res: Response
) => {
  const user = getRequestUser(req);
  const { issue } = await getIssueForMember(req.params.issueId, user);
  const comment = await findComment(issue._id.toString(), req.params.commentId);

  if (!comment.author.equals(user._id)) {
    throw new HttpError(403, 'You can only edit your own comments');
  }

  const body = req.body.body.trim();
  if (body !== comment.body) {
    comment.body = body;
    comment.editedAt = new Date();
    await comment.save();
  }

  const populated = await comment.populate<{ author: PopulatedAuthor | null }>(
    'author',
    AUTHOR_FIELDS
  );
  return res.json(toResponse(populated.toObject() as CommentDoc, user));
};

// DELETE /api/issues/:issueId/comments/:commentId (author or manager)
const deleteComment = async (
  req: Request<{ issueId: string; commentId: string }>,
  res: Response
) => {
  const user = getRequestUser(req);
  const { issue } = await getIssueForMember(req.params.issueId, user);
  const comment = await findComment(issue._id.toString(), req.params.commentId);

  if (!comment.author.equals(user._id) && !isManager(user)) {
    throw new HttpError(
      403,
      'Only the author, admins and project managers can delete this comment'
    );
  }

  await comment.deleteOne();
  return res.json({ _id: comment._id });
};

export default {
  getComments,
  createComment,
  updateComment,
  deleteComment,
};
