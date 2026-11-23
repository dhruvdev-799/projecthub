import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { ParamsDictionary } from 'express-serve-static-core';

import env from 'config/env';
import User from 'models/users';
import {
  getEmailProvider,
  passwordChangedEmail,
  passwordResetEmail,
} from 'services/email';
import {
  createResetToken,
  hashResetToken,
  resetTokenTtlMs,
} from 'utils/passwordReset';
import {
  authLimits,
  RateLimitResult,
  retryAfterSeconds,
  retryMessage,
} from 'utils/rateLimiter';
import { signToken } from 'utils/signToken';

const limits = authLimits();

// Compared against when the email is unknown, so failed logins take the same
// time whether or not an account exists (prevents account enumeration)
const DUMMY_HASH = bcrypt.hashSync('projecthub-timing-equaliser', 10);

const GENERIC_LOGIN_ERROR = 'Incorrect email or password';
const GENERIC_RESET_RESPONSE =
  'If an account exists for that email address, we have sent a link to reset the password.';

const clientIp = (req: Request) =>
  req.ip || req.socket.remoteAddress || 'unknown';

const tooMany = (res: Response, result: RateLimitResult, action: string) => {
  res.setHeader('Retry-After', String(retryAfterSeconds(result)));
  return res.status(429).json({ message: retryMessage(result, action) });
};

// POST /api/users/login
const loginUser = async (
  req: Request<ParamsDictionary, unknown, { email: string; password: string }>,
  res: Response
) => {
  const email = req.body.email.trim().toLowerCase();
  const ip = clientIp(req);
  const accountKey = `${ip}|${email}`;

  const perIp = limits.loginRequests.hit(ip);
  if (!perIp.allowed) return tooMany(res, perIp, 'login attempts');

  const failures = limits.loginFailures.check(accountKey);
  if (!failures.allowed) return tooMany(res, failures, 'failed login attempts');
  const accountFailures = limits.loginFailuresPerAccount.check(email);
  if (!accountFailures.allowed) {
    return tooMany(res, accountFailures, 'failed login attempts');
  }

  try {
    const user = await User.findOne({ email });
    const isValidPassword = await bcrypt.compare(
      req.body.password,
      user?.password ?? DUMMY_HASH
    );

    if (!user || !isValidPassword) {
      const result = limits.loginFailures.hit(accountKey);
      limits.loginFailuresPerAccount.hit(email);
      if (!result.allowed) {
        return tooMany(res, result, 'failed login attempts');
      }
      return res.status(401).json({ message: GENERIC_LOGIN_ERROR });
    }

    limits.loginFailures.reset(accountKey);
    const token = signToken({ _id: user._id.toString() });
    const userWithoutPassword = await User.findOne({ _id: user._id })
      .select('-password -passwordResetTokenHash -passwordResetExpires')
      .populate('org');

    return res.json({ token, user: userWithoutPassword });
  } catch (err) {
    console.log(err);
    return res.status(500).json({ message: 'Server error' });
  }
};

const sendResetEmail = async (email: string) => {
  const user = await User.findOne({ email });
  // Demo accounts have shared generated passwords and are never reset
  if (!user || user.isDemo) return;

  const { token, tokenHash, expiresAt } = createResetToken();
  // Requesting again replaces the previous token, so only the latest works
  user.passwordResetTokenHash = tokenHash;
  user.passwordResetExpires = expiresAt;
  await user.save();

  const link = `${env.clientUrl.replace(
    /\/$/,
    ''
  )}/reset-password?token=${token}`;
  await getEmailProvider().send(
    passwordResetEmail({
      to: user.email,
      firstName: user.firstName,
      link,
      expiresInMinutes: Math.round(resetTokenTtlMs() / 60000),
    })
  );
};

// POST /api/users/password-reset/request
const requestPasswordReset = (
  req: Request<ParamsDictionary, unknown, { email: string }>,
  res: Response
) => {
  const email = req.body.email.trim().toLowerCase();
  const ip = clientIp(req);

  const perIp = limits.resetRequestsPerIp.hit(ip);
  if (!perIp.allowed) return tooMany(res, perIp, 'password reset requests');

  // Always answer the same way, whether or not the account exists
  res.json({ message: GENERIC_RESET_RESPONSE });

  // Per-address limit is enforced silently so it cannot reveal accounts
  if (!limits.resetRequestsPerEmail.hit(email).allowed) return undefined;

  // Done after responding so response time does not reveal accounts
  sendResetEmail(email).catch((err) =>
    console.log('Password reset email failed', (err as Error).message)
  );
  return undefined;
};

// POST /api/users/password-reset/confirm
const confirmPasswordReset = async (
  req: Request<ParamsDictionary, unknown, { token: string; password: string }>,
  res: Response
) => {
  const ip = clientIp(req);
  const attempt = limits.resetConfirmations.hit(ip);
  if (!attempt.allowed) return tooMany(res, attempt, 'password reset attempts');

  const { token, password } = req.body;
  const user = await User.findOne({
    passwordResetTokenHash: hashResetToken(token),
    passwordResetExpires: { $gt: new Date() },
  });
  if (!user) {
    return res.status(400).json({
      message:
        'This reset link is invalid or has expired. Please request a new one.',
    });
  }

  user.password = await bcrypt.hash(password, await bcrypt.genSalt(10));
  // The token is single-use: remove it so it can never be reused
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  // Signs the user out everywhere (older JWTs are rejected)
  user.passwordChangedAt = new Date();
  await user.save();

  getEmailProvider()
    .send(passwordChangedEmail({ to: user.email, firstName: user.firstName }))
    .catch((err) =>
      console.log('Password changed email failed', (err as Error).message)
    );

  return res.json({
    message:
      'Your password has been reset. You can now sign in with your new password.',
  });
};

export default { loginUser, requestPasswordReset, confirmPasswordReset };
