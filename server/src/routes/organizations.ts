import express from 'express';

import organizationsController from 'controllers/organizations';
import { addMemberSchema, inviteMemberSchema, updateMemberSchema } from 'lib/zod';
import { validate } from 'middleware/validate';
import { asyncHandler } from 'utils/httpError';

const router = express.Router();

// GET /api/organizations/:orgId
router.get(
  '/:orgId',
  asyncHandler(organizationsController.getOrganizationById)
);

// POST /api/organizations/:orgId/members
router.post(
  '/:orgId/members',
  validate(addMemberSchema),
  asyncHandler(organizationsController.addMember)
);

// PATCH /api/organizations/:orgId/members/:userId
router.patch(
  '/:orgId/members/:userId',
  validate(updateMemberSchema),
  asyncHandler(organizationsController.updateMember)
);

// DELETE /api/organizations/:orgId/members/:userId
router.delete(
  '/:orgId/members/:userId',
  asyncHandler(organizationsController.removeMember)
);

// GET /api/organizations/:orgId/invitations
router.get('/:orgId/invitations', asyncHandler(organizationsController.getInvitations));

// POST /api/organizations/:orgId/invitations
router.post(
  '/:orgId/invitations',
  validate(inviteMemberSchema),
  asyncHandler(organizationsController.inviteMember)
);

// POST /api/organizations/:orgId/invitations/:invitationId/resend
router.post(
  '/:orgId/invitations/:invitationId/resend',
  asyncHandler(organizationsController.resendInvite)
);

// DELETE /api/organizations/:orgId/invitations/:invitationId
router.delete(
  '/:orgId/invitations/:invitationId',
  asyncHandler(organizationsController.revokeInvite)
);

export default router;
