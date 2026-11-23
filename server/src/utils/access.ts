import { Request } from 'express';
import { HydratedDocument, Types } from 'mongoose';

import Issue from 'models/issues';
import Project from 'models/projects';
import { IUser } from 'models/users';
import { isValidObjectId } from 'utils/columns';
import { HttpError } from 'utils/httpError';

export type AuthUser = HydratedDocument<IUser>;

type ProjectAccess = {
  _id: Types.ObjectId;
  name: string;
  members: Types.ObjectId[];
};

/** Roles that may manage projects, columns and imports. */
export const MANAGER_ROLES: NonNullable<IUser['role']>[] = [
  'admin',
  'project manager',
];

export const isManager = (user: Pick<IUser, 'role'>) =>
  Boolean(user.role && MANAGER_ROLES.includes(user.role));

/** The user set by verifyToken(); throws 401 if missing. */
export const getRequestUser = (req: Request): AuthUser => {
  const user = req.user as AuthUser | undefined;
  if (!user) throw new HttpError(401, 'Unauthorized');
  return user;
};

export const isProjectMember = (
  project: Pick<ProjectAccess, 'members'>,
  userId: Types.ObjectId | string
) => project.members.some((member) => member.equals(userId));

/**
 * Loads a project and checks the user is a member (403 otherwise).
 * Missing or malformed IDs give 404 so project IDs cannot be probed.
 */
export const getProjectForMember = async (
  projectId: string,
  user: AuthUser
): Promise<ProjectAccess> => {
  if (!isValidObjectId(projectId)) {
    throw new HttpError(404, 'Project not found');
  }
  const project = await Project.findById(projectId)
    .select('name members')
    .lean<ProjectAccess>();
  if (!project) throw new HttpError(404, 'Project not found');
  if (!isProjectMember(project, user._id)) {
    throw new HttpError(403, 'You are not a member of this project');
  }
  return project;
};

/** Like getProjectForMember, but also requires an admin / project manager. */
export const getProjectForManager = async (
  projectId: string,
  user: AuthUser
) => {
  const project = await getProjectForMember(projectId, user);
  if (!isManager(user)) {
    throw new HttpError(
      403,
      'Only admins and project managers can perform this action'
    );
  }
  return project;
};

/**
 * Loads an issue and checks the user is a member of the issue's project.
 * The project is derived from the issue on the server, never from the client.
 */
export const getIssueForMember = async (issueId: string, user: AuthUser) => {
  if (!isValidObjectId(issueId)) throw new HttpError(404, 'Issue not found');
  const issue = await Issue.findById(issueId);
  if (!issue) throw new HttpError(404, 'Issue not found');
  const project = await getProjectForMember(issue.project.toString(), user);
  return { issue, project };
};
