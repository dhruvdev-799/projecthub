import express from 'express';

import authController from 'controllers/auth';
import usersController from 'controllers/users';
import {
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  registerSchema,
  updateUserRoleSchema,
  updateUserOrgSchema,
  updateUserProfileSchema,
} from 'lib/zod';
import { validate } from 'middleware/validate';
import { verifyToken } from 'middleware/verifyToken';
import { asyncHandler } from 'utils/httpError';

const router = express.Router();

// POST /api/users/register
router.post(
  '/register',
  validate(registerSchema),
  usersController.registerUser
);

// POST /api/users/login
router.post(
  '/login',
  validate(loginSchema),
  asyncHandler(authController.loginUser)
);

// POST /api/users/password-reset/request
router.post(
  '/password-reset/request',
  validate(passwordResetRequestSchema),
  asyncHandler(authController.requestPasswordReset)
);

// POST /api/users/password-reset/confirm
router.post(
  '/password-reset/confirm',
  validate(passwordResetConfirmSchema),
  asyncHandler(authController.confirmPasswordReset)
);

// GET /api/users/:userId
router.get('/:userId', verifyToken(), usersController.getUserById);

// PATCH /api/users/:userId/org
router.patch(
  '/:userId/org',
  verifyToken(),
  validate(updateUserOrgSchema),
  usersController.updateUserOrg
);

// PATCH /api/users/:userId/profile
router.patch(
  '/:userId/profile',
  verifyToken(),
  validate(updateUserProfileSchema),
  usersController.updateUserProfile
);

// PATCH /api/users/:userId/role
router.patch(
  '/:userId/role',
  verifyToken(),
  validate(updateUserRoleSchema),
  usersController.updateUserRole
);

// POST /api/users/demo
router.post('/demo', usersController.createDemoAccount);

export default router;
