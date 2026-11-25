import bcrypt from 'bcryptjs';
import { HydratedDocument, Types } from 'mongoose';

import env from 'config/env';
import Invitation, { IInvitation } from 'models/invitations';
import Organization from 'models/organizations';
import Project from 'models/projects';
import User from 'models/users';
import { getEmailProvider, inviteEmail } from 'services/email';
import { AuthUser } from 'utils/access';
import { isValidObjectId } from 'utils/columns';
import { HttpError } from 'utils/httpError';
import { getOrgForAdmin, UserRole } from 'utils/orgMembers';
import { createResetToken, hashResetToken, RESET_TOKEN_PATTERN } from 'utils/passwordReset';

export type InvitationStatus = 'pending' | 'expired' | 'accepted' | 'revoked';

/** How long an invitation link stays valid (INVITE_TOKEN_TTL_HOURS, default 72). */
export const inviteTtlMs = () => {
  const hours = Number(process.env.INVITE_TOKEN_TTL_HOURS);
  return (Number.isFinite(hours) && hours > 0 ? hours : 72) * 60 * 60 * 1000;
};

export const invitationStatus = (
  invitation: Pick<IInvitation, 'state' | 'expiresAt'>,
  now = new Date()
): InvitationStatus => {
  if (invitation.state !== 'pending') return invitation.state;
  return invitation.expiresAt.getTime() <= now.getTime() ? 'expired' : 'pending';
};

/** What admins see; never includes the token hash. */
export const toAdminView = (invitation: IInvitation & { _id: Types.ObjectId }) => ({
  _id: invitation._id,
  email: invitation.email,
  firstName: invitation.firstName,
  lastName: invitation.lastName,
  role: invitation.role,
  position: invitation.position,
  projects: invitation.projects,
  status: invitationStatus(invitation),
  expiresAt: invitation.expiresAt,
  lastSentAt: invitation.lastSentAt,
  sendCount: invitation.sendCount,
  acceptedAt: invitation.acceptedAt,
  revokedAt: invitation.revokedAt,
  createdAt: invitation.createdAt,
});

const inviteLink = (token: string) =>
  `${env.clientUrl.replace(/\/$/, '')}/invite?token=${token}`;

/**
 * Development only: the invite link is also returned to the admin so the
 * workflow can be tested without a real mailbox. Never in production.
 */
const devLink = (token: string) => {
  if (env.isProduction) return undefined;
  const provider = getEmailProvider().name;
  return provider === 'dev' || provider === 'memory' ? inviteLink(token) : undefined;
};

const sendInvite = async (
  invitation: IInvitation,
  token: string,
  inviter: AuthUser,
  orgName: string
) => {
  await getEmailProvider().send(
    inviteEmail({
      to: invitation.email,
      firstName: invitation.firstName,
      inviterName: `${inviter.firstName} ${inviter.lastName}`,
      orgName,
      link: inviteLink(token),
      expiresInHours: Math.round(inviteTtlMs() / 3600000),
    })
  );
};

const validateProjects = (orgProjects: Types.ObjectId[], projectIds: string[]) => {
  const unique = Array.from(new Set(projectIds));
  if (unique.some((id) => !isValidObjectId(id))) {
    throw new HttpError(400, 'Invalid project');
  }
  const orgIds = new Set(orgProjects.map((id) => id.toString()));
  if (unique.some((id) => !orgIds.has(id))) {
    throw new HttpError(400, 'Projects must belong to your organization');
  }
  return unique.map((id) => new Types.ObjectId(id));
};

/** Admin invites someone by email; no account exists until they accept. */
export const createInvitation = async ({
  requester,
  orgId,
  firstName,
  lastName,
  email: rawEmail,
  role,
  position,
  projectIds = [],
}: {
  requester: AuthUser;
  orgId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  position?: string;
  projectIds?: string[];
}) => {
  const org = await getOrgForAdmin(orgId, requester);
  if (requester.isDemo || org.expireAt) {
    throw new HttpError(
      403,
      'Demo organizations are temporary, so people cannot be invited to them. Register your own account to invite your team.'
    );
  }
  const email = rawEmail.trim().toLowerCase();

  const existingUser = await User.findOne({ email }).select('org').lean();
  if (existingUser) {
    if (existingUser.org?.equals(org._id)) {
      throw new HttpError(409, 'This person is already a member of your organization');
    }
    if (existingUser.org) {
      throw new HttpError(409, 'This email address already belongs to another organization');
    }
    throw new HttpError(
      409,
      'This email address already has a ProjectHub account. Use “Add existing account” instead.'
    );
  }

  const projects = validateProjects(org.projects, projectIds);
  const { token, tokenHash } = createResetToken();
  const now = new Date();
  const details = {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    role,
    position: position?.trim() || undefined,
    projects,
    invitedBy: requester._id,
    tokenHash,
    expiresAt: new Date(now.getTime() + inviteTtlMs()),
    lastSentAt: now,
  };

  const pending = await Invitation.findOne({ org: org._id, email, state: 'pending' });
  let invitation: HydratedDocument<IInvitation>;
  if (pending) {
    if (invitationStatus(pending, now) === 'pending') {
      throw new HttpError(
        409,
        'There is already a pending invitation for this email. Resend it instead.'
      );
    }
    // An expired invitation is refreshed with the new details and token
    pending.set({ ...details, sendCount: pending.sendCount + 1 });
    invitation = await pending.save();
  } else {
    invitation = await Invitation.create({ ...details, org: org._id, email, sendCount: 1 });
  }

  await sendInvite(invitation, token, requester, org.name);
  return { invitation: toAdminView(invitation), devInviteLink: devLink(token) };
};

const getOrgInvitation = async (orgId: string, invitationId: string) => {
  if (!isValidObjectId(invitationId)) throw new HttpError(404, 'Invitation not found');
  const invitation = await Invitation.findOne({ _id: invitationId, org: orgId });
  if (!invitation) throw new HttpError(404, 'Invitation not found');
  return invitation;
};

export const listInvitations = async (requester: AuthUser, orgId: string) => {
  await getOrgForAdmin(orgId, requester);
  const invitations = await Invitation.find({ org: orgId }).sort({ createdAt: -1 }).lean();
  return invitations.map((inv) => toAdminView(inv));
};

/** Sends a fresh link (new token and expiry); the previous link stops working. */
export const resendInvitation = async (
  requester: AuthUser,
  orgId: string,
  invitationId: string
) => {
  const org = await getOrgForAdmin(orgId, requester);
  const invitation = await getOrgInvitation(orgId, invitationId);
  if (invitation.state !== 'pending') {
    throw new HttpError(400, `This invitation has already been ${invitation.state}`);
  }
  const { token, tokenHash } = createResetToken();
  const now = new Date();
  invitation.tokenHash = tokenHash;
  invitation.expiresAt = new Date(now.getTime() + inviteTtlMs());
  invitation.lastSentAt = now;
  invitation.sendCount += 1;
  await invitation.save();
  await sendInvite(invitation, token, requester, org.name);
  return { invitation: toAdminView(invitation), devInviteLink: devLink(token) };
};

export const revokeInvitation = async (
  requester: AuthUser,
  orgId: string,
  invitationId: string
) => {
  await getOrgForAdmin(orgId, requester);
  const invitation = await getOrgInvitation(orgId, invitationId);
  if (invitation.state !== 'pending') {
    throw new HttpError(400, `This invitation has already been ${invitation.state}`);
  }
  invitation.state = 'revoked';
  invitation.revokedAt = new Date();
  invitation.revokedBy = requester._id;
  await invitation.save();
  return toAdminView(invitation);
};

const INVALID_LINK = 'This invitation link is invalid. Ask your admin to send a new one.';

/** Looks up an invitation by its raw token and checks it can still be used. */
const findUsableInvitation = async (token: string) => {
  if (!RESET_TOKEN_PATTERN.test(token)) throw new HttpError(404, INVALID_LINK);
  const invitation = await Invitation.findOne({ tokenHash: hashResetToken(token) });
  if (!invitation) throw new HttpError(404, INVALID_LINK);
  const status = invitationStatus(invitation);
  if (status === 'accepted') {
    throw new HttpError(410, 'This invitation has already been used. Sign in with your password.');
  }
  if (status === 'revoked') {
    throw new HttpError(410, 'This invitation was cancelled by your admin.');
  }
  if (status === 'expired') {
    throw new HttpError(410, 'This invitation has expired. Ask your admin to resend it.');
  }
  return invitation;
};

/** Public details shown on the activation page. */
export const getInvitationPreview = async (token: string) => {
  const invitation = await findUsableInvitation(token);
  const [org, inviter] = await Promise.all([
    Organization.findById(invitation.org).select('name').lean(),
    User.findById(invitation.invitedBy).select('firstName lastName').lean(),
  ]);
  return {
    organization: org?.name ?? 'your team',
    invitedBy: inviter ? `${inviter.firstName} ${inviter.lastName}` : null,
    firstName: invitation.firstName,
    lastName: invitation.lastName,
    email: invitation.email,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
  };
};

/**
 * Activates the account. The invitation is claimed atomically first, so a
 * link can only ever be used once, even with simultaneous requests.
 */
export const acceptInvitation = async (token: string, password: string) => {
  const invitation = await findUsableInvitation(token);

  const claimed = await Invitation.findOneAndUpdate(
    {
      _id: invitation._id,
      tokenHash: invitation.tokenHash,
      state: 'pending',
      expiresAt: { $gt: new Date() },
    },
    { $set: { state: 'accepted', acceptedAt: new Date() } },
    { new: true }
  );
  if (!claimed) {
    throw new HttpError(410, 'This invitation has already been used or has expired.');
  }

  try {
    const org = await Organization.findById(claimed.org).select('projects');
    if (!org) throw new HttpError(410, 'The organization for this invitation no longer exists.');
    if (await User.exists({ email: claimed.email })) {
      throw new HttpError(409, 'An account with this email already exists. Sign in instead.');
    }

    const user = await User.create({
      firstName: claimed.firstName,
      lastName: claimed.lastName,
      email: claimed.email,
      password: await bcrypt.hash(password, await bcrypt.genSalt(10)),
      org: claimed.org,
      role: claimed.role,
      position: claimed.position,
      completedWelcome: true,
    });

    const orgProjects = new Set(org.projects.map((id) => id.toString()));
    const projects = claimed.projects.filter((id) => orgProjects.has(id.toString()));
    await Promise.all([
      Organization.updateOne({ _id: org._id }, { $addToSet: { members: user._id } }),
      Project.updateMany({ _id: { $in: projects } }, { $addToSet: { members: user._id } }),
      Invitation.updateOne({ _id: claimed._id }, { $set: { acceptedUser: user._id } }),
    ]);

    return { email: user.email, organization: org._id };
  } catch (err) {
    // Release the claim so a failed activation does not burn the invitation
    await Invitation.updateOne(
      { _id: claimed._id, acceptedUser: { $exists: false } },
      { $set: { state: 'pending' }, $unset: { acceptedAt: '' } }
    );
    throw err;
  }
};
