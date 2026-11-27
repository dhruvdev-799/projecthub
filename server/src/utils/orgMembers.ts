import { Types } from 'mongoose';

import Issue from 'models/issues';
import Notification from 'models/notifications';
import Organization from 'models/organizations';
import Project from 'models/projects';
import User, { IUser } from 'models/users';
import { AuthUser, getProjectForManager } from 'utils/access';
import { isValidObjectId } from 'utils/columns';
import { HttpError } from 'utils/httpError';

export type UserRole = NonNullable<IUser['role']>;

export const USER_ROLES: UserRole[] = ['admin', 'project manager', 'member'];

/** Fields that are safe to return for other users (no secrets). */
export const PUBLIC_USER_FIELDS =
  'firstName lastName email role position org createdAt updatedAt completedWelcome isDemo';

/** Fields never returned to clients. */
export const PRIVATE_USER_FIELDS =
  '-password -passwordResetTokenHash -passwordResetExpires';

/** Requires the requester to be an admin of this organisation. */
export const getOrgForAdmin = async (orgId: string, requester: AuthUser) => {
  if (!isValidObjectId(orgId)) {
    throw new HttpError(404, 'Organization not found');
  }
  if (!requester.org || !requester.org.equals(orgId)) {
    throw new HttpError(403, 'You are not a member of this organization');
  }
  if (requester.role !== 'admin') {
    throw new HttpError(403, 'Only admins can manage organization members');
  }
  const org = await Organization.findById(orgId);
  if (!org) throw new HttpError(404, 'Organization not found');
  return org;
};

const getMemberOfOrg = async (orgId: string, userId: string) => {
  if (!isValidObjectId(userId)) throw new HttpError(404, 'Member not found');
  const user = await User.findOne({ _id: userId, org: orgId });
  if (!user) throw new HttpError(404, 'Member not found');
  return user;
};

const countAdmins = (orgId: string) =>
  User.countDocuments({ org: orgId, role: 'admin' });

const toSafeUser = (userId: Types.ObjectId) =>
  User.findById(userId).select(PRIVATE_USER_FIELDS).populate('org');

/** Changes a member's role and/or position (admins only). */
export const updateOrgMember = async ({
  requester,
  orgId,
  userId,
  changes,
}: {
  requester: AuthUser;
  orgId: string;
  userId: string;
  changes: { role?: UserRole; position?: string };
}) => {
  await getOrgForAdmin(orgId, requester);
  const member = await getMemberOfOrg(orgId, userId);

  if (changes.role !== undefined) {
    if (!USER_ROLES.includes(changes.role)) {
      throw new HttpError(400, 'Role must be admin, project manager or member');
    }
    if (
      member.role === 'admin' &&
      changes.role !== 'admin' &&
      (await countAdmins(orgId)) <= 1
    ) {
      throw new HttpError(
        400,
        'An organization needs at least one admin. Make someone else an admin first.'
      );
    }
    member.role = changes.role;
  }
  if (changes.position !== undefined) {
    member.position = changes.position.trim();
  }
  await member.save();
  return toSafeUser(member._id);
};

/**
 * Adds an existing account that is not yet in any organisation. New people
 * are invited instead (see utils/invitations.ts).
 */
export const addOrgMember = async ({
  requester,
  orgId,
  email: rawEmail,
  role,
  position,
}: {
  requester: AuthUser;
  orgId: string;
  email: string;
  role: UserRole;
  position: string;
}) => {
  const org = await getOrgForAdmin(orgId, requester);
  if (requester.isDemo || org.expireAt) {
    throw new HttpError(
      403,
      'Demo organizations are temporary, so people cannot be added to them. Register your own account to manage members.'
    );
  }

  const email = rawEmail.trim().toLowerCase();
  const existing = await User.findOne({ email });

  if (existing) {
    if (existing.org?.equals(orgId)) {
      throw new HttpError(409, 'This person is already a member');
    }
    if (existing.org) {
      throw new HttpError(
        409,
        'This person already belongs to another organization'
      );
    }
    existing.org = org._id;
    existing.role = role;
    existing.position = position.trim();
    existing.completedWelcome = true;
    await existing.save();
    await Organization.updateOne(
      { _id: org._id },
      { $addToSet: { members: existing._id } }
    );
    return { status: 'added' as const, user: await toSafeUser(existing._id) };
  }

  // New people must accept an invitation; no account is created here
  throw new HttpError(
    404,
    'There is no ProjectHub account for this email. Send an invitation instead.'
  );
};

/**
 * Removes a member from the organisation and its projects. Their issues
 * stay, but are unassigned; projects always keep at least one member.
 */
export const removeOrgMember = async ({
  requester,
  orgId,
  userId,
}: {
  requester: AuthUser;
  orgId: string;
  userId: string;
}) => {
  const org = await getOrgForAdmin(orgId, requester);
  if (requester._id.equals(userId)) {
    throw new HttpError(400, 'You cannot remove yourself');
  }
  const member = await getMemberOfOrg(orgId, userId);

  const projects = await Project.find({ _id: { $in: org.projects } })
    .select('members')
    .lean();
  const memberProjects = projects.filter((project) =>
    project.members.some((id) => id.equals(member._id))
  );
  // A project must keep a member: hand sole-member projects to the admin
  const soleMemberProjects = memberProjects.filter(
    (project) => project.members.length === 1
  );

  await Project.updateMany(
    { _id: { $in: soleMemberProjects.map((p) => p._id) } },
    { $addToSet: { members: requester._id } }
  );
  await Project.updateMany(
    { _id: { $in: memberProjects.map((p) => p._id) } },
    { $pull: { members: member._id } }
  );
  const unassigned = await Issue.updateMany(
    { project: { $in: org.projects }, assignee: member._id },
    { $unset: { assignee: '' } }
  );
  await Notification.deleteMany({
    recipient: member._id,
    project: { $in: org.projects },
  });
  await Organization.updateOne(
    { _id: org._id },
    { $pull: { members: member._id } }
  );
  await User.updateOne(
    { _id: member._id },
    {
      $unset: { org: '', role: '', position: '' },
      $set: { completedWelcome: false },
    }
  );

  return {
    removedUserId: member._id,
    projectsUpdated: memberProjects.length,
    issuesUnassigned: unassigned.modifiedCount,
  };
};

/**
 * Replaces a project's member list (admins and project managers). Everyone
 * must belong to the project's organisation; removed members' issues in this
 * project are unassigned.
 */
export const setProjectMembers = async ({
  requester,
  projectId,
  memberIds,
}: {
  requester: AuthUser;
  projectId: string;
  memberIds: string[];
}) => {
  const project = await getProjectForManager(projectId, requester);
  const unique = Array.from(new Set(memberIds));
  if (unique.length === 0) {
    throw new HttpError(400, 'A project needs at least one member');
  }
  const org = await Organization.findOne({ projects: project._id }).select(
    'members'
  );
  if (!org) throw new HttpError(404, 'Organization not found');
  const orgMemberIds = new Set(org.members.map((id) => id.toString()));
  const outsider = unique.find((id) => !orgMemberIds.has(id));
  if (outsider) {
    throw new HttpError(
      400,
      'Every project member must belong to the organization'
    );
  }

  const removed = project.members.filter(
    (id) => !unique.includes(id.toString())
  );
  await Project.updateOne(
    { _id: project._id },
    { $set: { members: unique.map((id) => new Types.ObjectId(id)) } }
  );
  const unassigned = removed.length
    ? await Issue.updateMany(
        { project: project._id, assignee: { $in: removed } },
        { $unset: { assignee: '' } }
      )
    : { modifiedCount: 0 };

  const updated = await Project.findById(project._id)
    .populate({ path: 'members', select: PUBLIC_USER_FIELDS })
    .populate('columns.issues');
  return { project: updated, issuesUnassigned: unassigned.modifiedCount };
};
