import { Request, Response } from 'express';

import { acceptInvitation, getInvitationPreview } from 'utils/invitations';
import { RateLimiter, retryAfterSeconds, retryMessage } from 'utils/rateLimiter';

const envNumber = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

// Token lookups and activations from one IP address (slows token guessing)
const invitationAttempts = new RateLimiter({
  windowMs: envNumber('INVITE_RATE_LIMIT_WINDOW_MINUTES', 60) * 60 * 1000,
  max: envNumber('INVITE_MAX_ATTEMPTS_PER_IP', 30),
});

const limited = (req: Request, res: Response) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const attempt = invitationAttempts.hit(ip);
  if (attempt.allowed) return false;
  res.set('Retry-After', String(retryAfterSeconds(attempt)));
  res.status(429).json({ message: retryMessage(attempt, 'invitation attempts') });
  return true;
};

// GET /api/invitations/:token (public)
const previewInvitation = async (req: Request<{ token: string }>, res: Response) => {
  if (limited(req, res)) return undefined;
  return res.json(await getInvitationPreview(req.params.token));
};

// POST /api/invitations/:token/accept (public)
const accept = async (
  req: Request<{ token: string }, unknown, { password: string }>,
  res: Response
) => {
  if (limited(req, res)) return undefined;
  const result = await acceptInvitation(req.params.token, req.body.password);
  return res.status(201).json({
    message: 'Your account is active. Sign in with your email and new password.',
    email: result.email,
  });
};

export default { previewInvitation, accept };
