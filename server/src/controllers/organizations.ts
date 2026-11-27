import { Request, Response } from 'express';

import Organization from 'models/organizations';
import { getRequestUser } from 'utils/access';
import { isValidObjectId } from 'utils/columns';
import { HttpError } from 'utils/httpError';
import {
  createInvitation,
  listInvitations,
  resendInvitation,
  revokeInvitation,
} from 'utils/invitations';
import {
  addOrgMember,
  PUBLIC_USER_FIELDS,
  removeOrgMember,
  updateOrgMember,
  UserRole,
} from 'utils/orgMembers';

// GET /api/organizations/:orgId (members of the organisation only)
const getOrganizationById = async (
  req: Request<{ orgId: string }>,
  res: Response
) => {
  const requester = getRequestUser(req);
  const { orgId } = req.params;
  if (!isValidObjectId(orgId) || !requester.org?.equals(orgId)) {
    throw new HttpError(404, 'Organization not found');
  }
  const organization = await Organization.findOne({ _id: orgId }).populate({
    path: 'members',
    select: PUBLIC_USER_FIELDS,
  });
  if (!organization) throw new HttpError(404, 'Organization not found');
  return res.json(organization);
};

type AddMemberBody = {
  email: string;
  role: UserRole;
  position: string;
};

// POST /api/organizations/:orgId/members (admins)
const addMember = async (
  req: Request<{ orgId: string }, unknown, AddMemberBody>,
  res: Response
) => {
  const { email, role, position } = req.body;
  const result = await addOrgMember({
    requester: getRequestUser(req),
    orgId: req.params.orgId,
    email,
    role,
    position,
  });
  return res.status(201).json(result);
};

// PATCH /api/organizations/:orgId/members/:userId (admins)
const updateMember = async (
  req: Request<
    { orgId: string; userId: string },
    unknown,
    { role?: UserRole; position?: string }
  >,
  res: Response
) => {
  const user = await updateOrgMember({
    requester: getRequestUser(req),
    orgId: req.params.orgId,
    userId: req.params.userId,
    changes: { role: req.body.role, position: req.body.position },
  });
  return res.json(user);
};

// DELETE /api/organizations/:orgId/members/:userId (admins)
const removeMember = async (
  req: Request<{ orgId: string; userId: string }>,
  res: Response
) => {
  const result = await removeOrgMember({
    requester: getRequestUser(req),
    orgId: req.params.orgId,
    userId: req.params.userId,
  });
  return res.json(result);
};

type InviteBody = {
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  position?: string;
  projectIds?: string[];
};

// GET /api/organizations/:orgId/invitations (admins)
const getInvitations = async (req: Request<{ orgId: string }>, res: Response) =>
  res.json(await listInvitations(getRequestUser(req), req.params.orgId));

// POST /api/organizations/:orgId/invitations (admins)
const inviteMember = async (
  req: Request<{ orgId: string }, unknown, InviteBody>,
  res: Response
) => {
  const { firstName, lastName, email, role, position, projectIds } = req.body;
  const result = await createInvitation({
    requester: getRequestUser(req),
    orgId: req.params.orgId,
    firstName,
    lastName,
    email,
    role,
    position,
    projectIds,
  });
  return res.status(201).json(result);
};

// POST /api/organizations/:orgId/invitations/:invitationId/resend (admins)
const resendInvite = async (
  req: Request<{ orgId: string; invitationId: string }>,
  res: Response
) =>
  res.json(
    await resendInvitation(getRequestUser(req), req.params.orgId, req.params.invitationId)
  );

// DELETE /api/organizations/:orgId/invitations/:invitationId (admins)
const revokeInvite = async (
  req: Request<{ orgId: string; invitationId: string }>,
  res: Response
) =>
  res.json(
    await revokeInvitation(getRequestUser(req), req.params.orgId, req.params.invitationId)
  );

export default {
  getOrganizationById,
  addMember,
  updateMember,
  removeMember,
  getInvitations,
  inviteMember,
  resendInvite,
  revokeInvite,
};
