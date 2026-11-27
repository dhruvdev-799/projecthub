import express from 'express';

import invitationsController from 'controllers/invitations';
import { acceptInvitationSchema } from 'lib/zod';
import { validate } from 'middleware/validate';
import { asyncHandler } from 'utils/httpError';

// Public: the invitee has no account (and no session) yet
const router = express.Router();

// GET /api/invitations/:token
router.get('/:token', asyncHandler(invitationsController.previewInvitation));

// POST /api/invitations/:token/accept
router.post(
  '/:token/accept',
  validate(acceptInvitationSchema),
  asyncHandler(invitationsController.accept)
);

export default router;
