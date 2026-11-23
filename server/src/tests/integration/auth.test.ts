import 'module-alias/register';
import assert from 'node:assert';
import { after, before, describe, it } from 'node:test';

import mongoose from 'mongoose';

import {
  createClient,
  hasTestDatabase,
  registerUser,
  startTestApp,
  TestContext,
  TestUser,
} from '../helpers/testApp';

type Outbox = { to: string; subject: string; text: string; html: string }[];

const waitFor = async <T>(fn: () => T | undefined, timeoutMs = 3000) => {
  const started = Date.now();
  for (;;) {
    const value = fn();
    if (value) return value;
    if (Date.now() - started > timeoutMs) return undefined;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      setTimeout(resolve, 25);
    });
  }
};

describe(
  'authentication hardening and password reset',
  { skip: !hasTestDatabase() && 'TEST_MONGO_URI not set' },
  () => {
    let ctx: TestContext;
    let api: ReturnType<typeof createClient>;
    let user: TestUser;
    let outbox: Outbox;

    before(async () => {
      process.env.LOGIN_MAX_FAILED_ATTEMPTS = '3';
      process.env.LOGIN_MAX_REQUESTS_PER_IP = '100';
      process.env.RESET_MAX_REQUESTS_PER_IP = '8';
      process.env.RESET_MAX_REQUESTS_PER_EMAIL = '20';
      ctx = await startTestApp('auth');
      api = createClient(ctx.baseUrl);
      user = await registerUser(api, 'Reset');
      ({ memoryOutbox: outbox } = (await import(
        'services/email'
      )) as unknown as { memoryOutbox: Outbox });
    });

    after(async () => {
      await ctx?.close();
    });

    const login = (email: string, password: string) =>
      api('POST', '/users/login', { body: { email, password } });

    describe('login', () => {
      it('accepts the email in any letter case', async () => {
        const res = await login(user.email.toUpperCase(), user.password);
        assert.strictEqual(res.status, 200);
        assert.ok(res.data.token);
        assert.strictEqual(res.data.user.password, undefined);
        assert.strictEqual(res.data.user.passwordResetTokenHash, undefined);
      });

      it('gives the same answer for unknown accounts and wrong passwords', async () => {
        const unknown = await login('nobody@example.test', 'whatever-1');
        const wrong = await login(user.email, 'wrong-password');
        assert.strictEqual(unknown.status, 401);
        assert.strictEqual(wrong.status, 401);
        assert.deepStrictEqual(unknown.data, wrong.data);
      });

      it('temporarily blocks repeated failed attempts with 429 and Retry-After', async () => {
        const victim = await registerUser(api, 'Locked');
        await login(victim.email, 'wrong-pass-1');
        await login(victim.email, 'wrong-pass-2');
        const third = await login(victim.email, 'wrong-pass-3');
        // The third failure is still evaluated normally...
        assert.strictEqual(third.status, 401);
        // ...after which even the correct password is refused for a while
        const blocked = await login(victim.email, victim.password);
        assert.strictEqual(blocked.status, 429);
        assert.ok(Number(blocked.headers.get('retry-after')) > 0);
        assert.match(blocked.data.message, /Too many failed login attempts/);
        // Other accounts are unaffected
        const other = await login(user.email, user.password);
        assert.strictEqual(other.status, 200);
      });

      it('resets the failure count after a successful login', async () => {
        const person = await registerUser(api, 'Recover');
        await login(person.email, 'wrong-pass-1');
        await login(person.email, 'wrong-pass-2');
        assert.strictEqual(
          (await login(person.email, person.password)).status,
          200
        );
        assert.strictEqual(
          (await login(person.email, 'wrong-pass-3')).status,
          401
        );
      });
    });

    describe('password reset', () => {
      let token = '';

      it('responds generically and only emails existing accounts', async () => {
        const sentBefore = outbox.length;
        const unknown = await api('POST', '/users/password-reset/request', {
          body: { email: 'missing@example.test' },
        });
        const known = await api('POST', '/users/password-reset/request', {
          body: { email: user.email },
        });
        assert.strictEqual(unknown.status, 200);
        assert.strictEqual(known.status, 200);
        assert.deepStrictEqual(unknown.data, known.data);

        const email = await waitFor(() =>
          outbox.slice(sentBefore).find((m) => m.to === user.email)
        );
        assert.ok(email, 'reset email should be sent');
        assert.strictEqual(
          outbox
            .slice(sentBefore)
            .filter((m) => m.to === 'missing@example.test').length,
          0
        );
        const match = email.text.match(/reset-password\?token=([a-f0-9]{64})/);
        assert.ok(match, 'email contains a reset link');
        [, token] = match;
      });

      it('stores only a hash of the token with a short expiry', async () => {
        const doc = await mongoose
          .model('User')
          .findOne({ email: user.email })
          .lean<{
            passwordResetTokenHash?: string;
            passwordResetExpires?: Date;
          }>();
        assert.ok(doc?.passwordResetTokenHash);
        assert.notStrictEqual(doc.passwordResetTokenHash, token);
        assert.ok(!JSON.stringify(doc).includes(token));
        const minutesLeft =
          ((doc.passwordResetExpires as Date).getTime() - Date.now()) / 60000;
        assert.ok(minutesLeft > 25 && minutesLeft <= 30);
      });

      it('rejects invalid tokens and weak passwords', async () => {
        const bad = await api('POST', '/users/password-reset/confirm', {
          body: { token: 'a'.repeat(64), password: 'new-password-1' },
        });
        assert.strictEqual(bad.status, 400);
        const malformed = await api('POST', '/users/password-reset/confirm', {
          body: { token: 'not-a-token', password: 'new-password-1' },
        });
        assert.strictEqual(malformed.status, 400);
        const weak = await api('POST', '/users/password-reset/confirm', {
          body: { token, password: 'short' },
        });
        assert.strictEqual(weak.status, 400);
      });

      it('resets the password once and signs out existing sessions', async () => {
        const session = await login(user.email, user.password);
        // JWT "iat" has one-second precision
        await new Promise((resolve) => {
          setTimeout(resolve, 1100);
        });

        const res = await api('POST', '/users/password-reset/confirm', {
          body: { token, password: 'brand-new-password' },
        });
        assert.strictEqual(res.status, 200);

        const oldSession = await api(
          'GET',
          `/users/${user.user._id as string}`,
          {
            token: session.data.token,
          }
        );
        assert.strictEqual(oldSession.status, 401);
        assert.strictEqual(
          (await login(user.email, user.password)).status,
          401
        );
        const fresh = await login(user.email, 'brand-new-password');
        assert.strictEqual(fresh.status, 200);
        const me = await api('GET', `/users/${user.user._id as string}`, {
          token: fresh.data.token,
        });
        assert.strictEqual(me.status, 200);

        const reuse = await api('POST', '/users/password-reset/confirm', {
          body: { token, password: 'another-password' },
        });
        assert.strictEqual(reuse.status, 400);
        assert.ok(
          await waitFor(() =>
            outbox.find((m) => m.subject.includes('password was changed'))
          )
        );
      });

      it('rejects expired tokens', async () => {
        const sentBefore = outbox.length;
        await api('POST', '/users/password-reset/request', {
          body: { email: user.email },
        });
        const email = await waitFor(() => outbox.slice(sentBefore)[0]);
        const expiredToken = email?.text.match(/token=([a-f0-9]{64})/)?.[1];
        assert.ok(expiredToken);
        await mongoose
          .model('User')
          .updateOne(
            { email: user.email },
            { passwordResetExpires: new Date(Date.now() - 1000) }
          );
        const res = await api('POST', '/users/password-reset/confirm', {
          body: { token: expiredToken, password: 'expired-attempt' },
        });
        assert.strictEqual(res.status, 400);
      });

      it('rate limits reset requests per IP address', async () => {
        let limited;
        for (let i = 0; i < 10 && !limited; i += 1) {
          // eslint-disable-next-line no-await-in-loop
          const res = await api('POST', '/users/password-reset/request', {
            body: { email: `spam${i}@example.test` },
          });
          if (res.status === 429) limited = res;
        }
        assert.ok(limited, 'expected a 429 response');
        assert.ok(Number(limited.headers.get('retry-after')) > 0);
      });
    });
  }
);
