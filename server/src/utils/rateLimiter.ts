/*
In-memory fixed-window rate limiter.

Limitation: counters live in this process only. With several server
instances (or after a restart) each instance keeps its own counts, so use a
shared store such as Redis for multi-instance production deployments.
*/

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
};

type Entry = { count: number; resetAt: number };

export class RateLimiter {
  private entries = new Map<string, Entry>();

  readonly windowMs: number;

  readonly max: number;

  private now: () => number;

  constructor({
    windowMs,
    max,
    now = Date.now,
  }: {
    windowMs: number;
    max: number;
    now?: () => number;
  }) {
    this.windowMs = windowMs;
    this.max = max;
    this.now = now;
  }

  private current(key: string) {
    const now = this.now();
    const entry = this.entries.get(key);
    if (!entry || entry.resetAt <= now) return null;
    return entry;
  }

  /** Whether another attempt is allowed, without counting one. */
  check(key: string): RateLimitResult {
    const entry = this.current(key);
    if (!entry || entry.count < this.max) {
      return {
        allowed: true,
        remaining: this.max - (entry?.count ?? 0),
        retryAfterMs: 0,
      };
    }
    return {
      allowed: false,
      remaining: 0,
      retryAfterMs: entry.resetAt - this.now(),
    };
  }

  /** Counts an attempt and reports whether it was within the limit. */
  hit(key: string): RateLimitResult {
    this.prune();
    const now = this.now();
    const entry = this.current(key) ?? {
      count: 0,
      resetAt: now + this.windowMs,
    };
    entry.count += 1;
    this.entries.set(key, entry);
    const allowed = entry.count <= this.max;
    return {
      allowed,
      remaining: Math.max(this.max - entry.count, 0),
      retryAfterMs: allowed ? 0 : entry.resetAt - now,
    };
  }

  reset(key: string) {
    this.entries.delete(key);
  }

  /** Drops expired entries so memory use stays bounded. */
  private prune() {
    if (this.entries.size < 10000) return;
    const now = this.now();
    this.entries.forEach((entry, key) => {
      if (entry.resetAt <= now) this.entries.delete(key);
    });
  }
}

const envNumber = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const minutes = (value: number) => value * 60 * 1000;

/** Limits used by the authentication routes (configurable via env). */
export const authLimits = () => {
  const loginWindow = minutes(envNumber('LOGIN_RATE_LIMIT_WINDOW_MINUTES', 15));
  const resetWindow = minutes(envNumber('RESET_RATE_LIMIT_WINDOW_MINUTES', 60));
  return {
    // Failed logins for one account from one IP address
    loginFailures: new RateLimiter({
      windowMs: loginWindow,
      max: envNumber('LOGIN_MAX_FAILED_ATTEMPTS', 5),
    }),
    // Failed logins for one account from any IP (slows distributed guessing)
    loginFailuresPerAccount: new RateLimiter({
      windowMs: loginWindow,
      max: envNumber('LOGIN_MAX_FAILED_ATTEMPTS_PER_ACCOUNT', 50),
    }),
    // All login requests from one IP address
    loginRequests: new RateLimiter({
      windowMs: loginWindow,
      max: envNumber('LOGIN_MAX_REQUESTS_PER_IP', 30),
    }),
    // Password reset emails requested from one IP / for one address
    resetRequestsPerIp: new RateLimiter({
      windowMs: resetWindow,
      max: envNumber('RESET_MAX_REQUESTS_PER_IP', 10),
    }),
    resetRequestsPerEmail: new RateLimiter({
      windowMs: resetWindow,
      max: envNumber('RESET_MAX_REQUESTS_PER_EMAIL', 3),
    }),
    // Attempts to use reset tokens from one IP address
    resetConfirmations: new RateLimiter({
      windowMs: resetWindow,
      max: envNumber('RESET_MAX_CONFIRMATIONS_PER_IP', 20),
    }),
  };
};

export const retryAfterSeconds = (result: RateLimitResult) =>
  Math.max(Math.ceil(result.retryAfterMs / 1000), 1);

export const retryMessage = (result: RateLimitResult, action: string) => {
  const mins = Math.ceil(result.retryAfterMs / 60000);
  return `Too many ${action}. Please wait ${mins} minute${
    mins === 1 ? '' : 's'
  } and try again.`;
};
