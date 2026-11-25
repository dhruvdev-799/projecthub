import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { ParamsDictionary } from 'express-serve-static-core';
import { Types } from 'mongoose';

import Issue from 'models/issues';
import Organization from 'models/organizations';
import ProjectHistory from 'models/projectHistory';
import Project from 'models/projects';
import User from 'models/users';
import { getRequestUser } from 'utils/access';
import { isValidObjectId } from 'utils/columns';
import { generateDemoData } from 'utils/generateDemoData';
import { HttpError } from 'utils/httpError';
import { updateOrgMember, UserRole } from 'utils/orgMembers';
import { signToken } from 'utils/signToken';

// Never returned to clients
const PRIVATE_USER_FIELDS =
  '-password -passwordResetTokenHash -passwordResetExpires';

type RegisterUserReqBody = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
};

const registerUser = async (
  req: Request<ParamsDictionary, any, RegisterUserReqBody>,
  res: Response
) => {
  try {
    const { firstName, lastName, password } = req.body;
    const email = req.body.email.trim().toLowerCase();

    const emailExists = await User.findOne({ email });
    if (emailExists) {
      return res.status(409).json({ message: 'Email already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      firstName,
      lastName,
      email,
      password: hashedPassword,
    });

    const savedUser = await newUser.save();

    const token = signToken({ _id: savedUser._id.toString() });
    const userWithoutPassword = await User.findOne({ email })
      .select(PRIVATE_USER_FIELDS)
      .populate('org');

    return res.json({ token, user: userWithoutPassword });
  } catch (err) {
    return res.status(400).json(err);
  }
};

const getUserById = async (req: Request, res: Response) => {
  try {
    const requester = getRequestUser(req);
    const isSelf = requester._id.equals(req.params.userId);
    if (!isSelf && !isValidObjectId(req.params.userId)) {
      return res.status(404).json({ message: 'User not found' });
    }
    const user = await User.findOne({
      _id: req.params.userId,
    })
      .select(PRIVATE_USER_FIELDS)
      .populate('org');
    // Users can see themselves and people in their own organisation only
    const sameOrg =
      user?.org &&
      requester.org &&
      (user.org as unknown as { _id: Types.ObjectId })._id.equals(requester.org);
    if (!user || (!isSelf && !sameOrg)) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.json(user);
  } catch (err) {
    return res.status(400).json(err);
  }
};

type UpdateUserOrgReqBody = {
  org: string;
  position: string;
  role: 'admin' | 'project manager' | 'member';
};

const updateUserOrg = async (
  req: Request<ParamsDictionary, any, UpdateUserOrgReqBody>,
  res: Response
) => {
  const { userId } = req.params;
  const { org, position, role } = req.body;

  try {
    // Only the signed-in user can create their own organisation (onboarding)
    if (!getRequestUser(req)._id.equals(userId)) {
      return res
        .status(403)
        .json({ message: 'You can only set up your own account' });
    }
    const user = await User.findOne({ _id: userId }).select(
      PRIVATE_USER_FIELDS
    );
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (user.org) {
      return res
        .status(409)
        .json({ message: 'You already belong to an organization' });
    }

    const newOrg = new Organization({
      name: org,
      members: [userId],
    });
    const savedOrg = await newOrg.save();

    user.org = savedOrg._id;
    user.position = position;
    user.role = role;
    const savedUser = await user.save();
    const populatedUser = await savedUser.populate('org');
    return res.json(populatedUser);
  } catch (err) {
    return res.status(400).json(err);
  }
};

type UpdateUserProfileReqBody = {
  firstName: string;
  lastName: string;
  position: string;
};

const updateUserProfile = async (
  req: Request<ParamsDictionary, any, UpdateUserProfileReqBody>,
  res: Response
) => {
  const { userId } = req.params;
  const { firstName, lastName, position } = req.body;

  try {
    if (!getRequestUser(req)._id.equals(userId)) {
      return res
        .status(403)
        .json({ message: 'You can only edit your own profile' });
    }
    // Only these fields can be changed here (never email, role or password)
    const user = await User.findOneAndUpdate(
      { _id: userId },
      {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        position: position.trim(),
      },
      { new: true, runValidators: true }
    )
      .select(PRIVATE_USER_FIELDS)
      .populate('org');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.json(user);
  } catch (err) {
    return res.status(400).json(err);
  }
};

type UpdateUserRoleReqBody = {
  role: string;
};

// PATCH /api/users/:userId/role (admins only, within their organisation)
const updateUserRole = async (
  req: Request<ParamsDictionary, any, UpdateUserRoleReqBody>,
  res: Response
) => {
  try {
    const user = await updateOrgMember({
      requester: getRequestUser(req),
      orgId: getRequestUser(req).org?.toString() ?? '',
      userId: req.params.userId,
      changes: { role: req.body.role as UserRole },
    });
    return res.json(user);
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ message: err.message });
    }
    return res.status(400).json(err);
  }
};

const createDemoAccount = async (req: Request, res: Response) => {
  try {
    const { users, organization, projects, issues, projectsHistory } =
      generateDemoData();

    const p1 = User.insertMany(users);
    const p2 = Organization.create(organization);
    const p3 = Project.insertMany(projects);
    const p4 = Issue.insertMany(issues);
    const p5 = ProjectHistory.insertMany(projectsHistory);

    await Promise.all([p1, p2, p3, p4, p5]);

    const userWithoutPassword = await User.findOne({ _id: users[0]._id })
      .select(PRIVATE_USER_FIELDS)
      .populate('org');
    if (!userWithoutPassword) {
      return res
        .status(500)
        .json({ message: 'Failed to generate demo account' });
    }

    const token = signToken({ _id: userWithoutPassword._id.toString() });

    return res.json({ token, user: userWithoutPassword });
  } catch (err) {
    return res.status(500).json(err);
  }
};

export default {
  registerUser,
  getUserById,
  updateUserOrg,
  updateUserProfile,
  updateUserRole,
  createDemoAccount,
};
