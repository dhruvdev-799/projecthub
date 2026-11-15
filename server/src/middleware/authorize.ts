import { NextFunction, Request, Response } from 'express';
import { HydratedDocument } from 'mongoose';

import Project from 'models/projects';
import { IUser } from 'models/users';
import { isValidObjectId } from 'utils/columns';

type Role = NonNullable<IUser['role']>;

/** Rejects requests whose listed route params are not valid ObjectIds. */
export const validateObjectIdParams =
  (...params: string[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    const invalid = params.find((param) => !isValidObjectId(req.params[param]));
    if (invalid) {
      return res.status(400).json({ message: `Invalid ${invalid}` });
    }
    return next();
  };

/**
 * Allows the request only if the authenticated user (set by verifyToken) has
 * one of `roles` and is a member of the project in `req.params.projectId`.
 */
export const authorizeProjectRoles =
  (roles: Role[]) =>
  async (req: Request, res: Response, next: NextFunction) => {
    const user = req.user as HydratedDocument<IUser> | undefined;
    if (!user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    try {
      const project = await Project.findById(req.params.projectId)
        .select('members')
        .lean();
      if (!project) {
        return res.status(404).json({ message: 'Project not found' });
      }

      const isMember = project.members.some((member) =>
        member.equals(user._id)
      );
      if (!isMember) {
        return res
          .status(403)
          .json({ message: 'You are not a member of this project' });
      }

      if (!user.role || !roles.includes(user.role)) {
        return res.status(403).json({
          message: 'Only admins and project managers can manage board columns',
        });
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
