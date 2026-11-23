import { createHash, randomBytes, timingSafeEqual } from 'crypto';

/** Minutes a reset link stays valid (RESET_TOKEN_TTL_MINUTES, default 30). */
export const resetTokenTtlMs = () => {
  const value = Number(process.env.RESET_TOKEN_TTL_MINUTES);
  return (Number.isFinite(value) && value > 0 ? value : 30) * 60 * 1000;
};

export const RESET_TOKEN_PATTERN = /^[a-f0-9]{64}$/;

/** Only this hash is stored; the token itself is only ever sent by email. */
export const hashResetToken = (token: string) =>
  createHash('sha256').update(token, 'utf8').digest('hex');

/** 256 bits from a cryptographically secure random generator. */
export const createResetToken = (now = Date.now()) => {
  const token = randomBytes(32).toString('hex');
  return {
    token,
    tokenHash: hashResetToken(token),
    expiresAt: new Date(now + resetTokenTtlMs()),
  };
};

/** Constant-time comparison of a token with a stored hash. */
export const tokenMatchesHash = (token: string, storedHash: string) => {
  const candidate = Buffer.from(hashResetToken(token), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return (
    candidate.length === stored.length && timingSafeEqual(candidate, stored)
  );
};

/**
 * True if a JWT issued at `issuedAtSeconds` predates a password change, so
 * sessions from before a reset are no longer accepted.
 */
export const isTokenIssuedBeforePasswordChange = (
  issuedAtSeconds: number | undefined,
  passwordChangedAt: Date | undefined
) => {
  if (!passwordChangedAt || !issuedAtSeconds) return false;
  return issuedAtSeconds < Math.floor(passwordChangedAt.getTime() / 1000);
};
