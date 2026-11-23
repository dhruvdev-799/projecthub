import express from 'express';

import commentsController from 'controllers/comments';
import { commentSchema } from 'lib/zod';
import { validate } from 'middleware/validate';
import { asyncHandler } from 'utils/httpError';

const router = express.Router();

// GET /api/issues/:issueId/comments
router.get('/:issueId/comments', asyncHandler(commentsController.getComments));

// POST /api/issues/:issueId/comments
router.post(
  '/:issueId/comments',
  validate(commentSchema),
  asyncHandler(commentsController.createComment)
);

// PATCH /api/issues/:issueId/comments/:commentId
router.patch(
  '/:issueId/comments/:commentId',
  validate(commentSchema),
  asyncHandler(commentsController.updateComment)
);

// DELETE /api/issues/:issueId/comments/:commentId
router.delete(
  '/:issueId/comments/:commentId',
  asyncHandler(commentsController.deleteComment)
);

export default router;
