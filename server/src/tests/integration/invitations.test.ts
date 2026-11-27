import 'module-alias/register';
import assert from 'node:assert';
import { after, before, describe, it } from 'node:test';

import mongoose from 'mongoose';

import {
  createClient,
  createProjectWithMembers,
  hasTestDatabase,
  Json,
  registerUser,
  startTestApp,
  TestContext,
  TestUser,
} from '../helpers/testApp';

type Outbox = { to: string; subject: string; text: string; html?: string }[];

/**
 * The full team workflow with real accounts: an admin invites two people,
 * both activate through their emailed links, collaborate on an issue and
 * receive in-app notifications. Also covers token misuse and permissions.
 */
describe(
  'team invitations and two-user collaboration',
  { skip: !hasTestDatabase() && 'TEST_MONGO_URI not set' },
  () => {
    let ctx: TestContext;
    let api: ReturnType<typeof createClient>;
    let admin: TestUser;
    let orgId: string;
    let projectId: string;
    let project: Json;
    let outbox: Outbox;

    const people = {
      alice: { email: 'alice.real@example.test', password: 'alice-pass-123' },
      bob: { email: 'bob.real@example.test', password: 'bob-pass-1234' },
    };
    const sessions: Record<'alice' | 'bob', TestUser> = {} as never;
    let issueId: string;

    const tokenFrom = (to: string) => {
      const mails = outbox.filter((m) => m.to === to);
      const last = mails[mails.length - 1];
      return last?.text.match(/\/invite\?token=([a-f0-9]{64})/)?.[1];
    };

    const unread = async (user: TestUser) =>
      (await api('GET', '/notifications/unread-count', { token: user.token })).data
        .count as number;

    const login = async (email: string, password: string) => {
      const res = await api('POST', '/users/login', { body: { email, password } });
      assert.strictEqual(res.status, 200, res.raw);
      return { token: res.data.token, user: res.data.user, email, password } as TestUser;
    };

    before(async () => {
      ctx = await startTestApp('invitations');
      api = createClient(ctx.baseUrl);
      admin = await registerUser(api, 'Admin');
      ({ orgId, projectId, project } = await createProjectWithMembers(api, admin));
      ({ memoryOutbox: outbox } = (await import('services/email')) as unknown as {
        memoryOutbox: Outbox;
      });
    });

    after(async () => {
      await ctx?.close();
    });

    describe('inviting and activating', () => {
      it('step 2-3: admin invites A; an email with a single-use link is sent', async () => {
        const res = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: {
            firstName: 'Alice',
            lastName: 'Real',
            email: '  Alice.Real@Example.test ',
            role: 'member',
            position: 'Developer',
          },
        });
        assert.strictEqual(res.status, 201, res.raw);
        assert.strictEqual(res.data.invitation.status, 'pending');
        assert.strictEqual(res.data.invitation.email, people.alice.email);
        assert.strictEqual(res.data.invitation.tokenHash, undefined);
        // Development/test helper link matches the emailed one
        const token = tokenFrom(people.alice.email);
        assert.ok(token, 'invitation email sent');
        assert.ok((res.data.devInviteLink as string).endsWith(`token=${token}`));

        // No account exists until the invitation is accepted
        const User = mongoose.model('User');
        assert.strictEqual(await User.exists({ email: people.alice.email }), null);
        // Only the SHA-256 hash is stored, never the raw token
        const Invitation = mongoose.model('Invitation');
        const stored: Json = await Invitation.findOne({ email: people.alice.email }).lean();
        assert.notStrictEqual(stored.tokenHash, token);
        assert.strictEqual(JSON.stringify(stored).includes(token), false);
      });

      it('validates input and prevents duplicates', async () => {
        const bad = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: { firstName: 'X', lastName: 'Y', email: 'not-an-email', role: 'member' },
        });
        assert.strictEqual(bad.status, 400);
        const noName = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: { firstName: ' ', lastName: 'Y', email: 'x@example.test', role: 'member' },
        });
        assert.strictEqual(noName.status, 400);
        const badRole = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: { firstName: 'X', lastName: 'Y', email: 'x@example.test', role: 'owner' },
        });
        assert.strictEqual(badRole.status, 400);

        const duplicate = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: { firstName: 'A', lastName: 'R', email: people.alice.email, role: 'member' },
        });
        assert.strictEqual(duplicate.status, 409);
        assert.match(duplicate.data.message, /pending invitation/);

        const existing = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: { firstName: 'A', lastName: 'D', email: admin.email, role: 'member' },
        });
        assert.strictEqual(existing.status, 409);
        assert.match(existing.data.message, /already a member/);

        const foreignProject = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: {
            firstName: 'P',
            lastName: 'Q',
            email: 'pq@example.test',
            role: 'member',
            projectIds: [new mongoose.Types.ObjectId().toString()],
          },
        });
        assert.strictEqual(foreignProject.status, 400);
      });

      it('step 4: A opens the link, sees the details and sets a password', async () => {
        const token = tokenFrom(people.alice.email) as string;
        const preview = await api('GET', `/invitations/${token}`);
        assert.strictEqual(preview.status, 200, preview.raw);
        assert.strictEqual(preview.data.organization, 'Test Org');
        assert.strictEqual(preview.data.email, people.alice.email);
        assert.strictEqual(preview.data.firstName, 'Alice');
        assert.strictEqual(preview.data.invitedBy, 'Admin User');
        assert.strictEqual(preview.data.role, 'member');

        const short = await api('POST', `/invitations/${token}/accept`, {
          body: { password: 'short' },
        });
        assert.strictEqual(short.status, 400);

        const accept = await api('POST', `/invitations/${token}/accept`, {
          body: { password: people.alice.password },
        });
        assert.strictEqual(accept.status, 201, accept.raw);
        assert.strictEqual(accept.data.email, people.alice.email);
        // Activation does not sign the user in: they log in normally
        assert.strictEqual(accept.data.token, undefined);

        sessions.alice = await login(people.alice.email, people.alice.password);
        assert.strictEqual(sessions.alice.user.org._id, orgId);
        assert.strictEqual(sessions.alice.user.role, 'member');
        assert.strictEqual(sessions.alice.user.position, 'Developer');
        assert.strictEqual(sessions.alice.user.completedWelcome, true);
        assert.strictEqual(sessions.alice.user.password, undefined);
      });

      it('step 16: rejects reused, invalid and malformed tokens', async () => {
        const used = tokenFrom(people.alice.email) as string;
        const reuse = await api('POST', `/invitations/${used}/accept`, {
          body: { password: 'another-pass-1' },
        });
        assert.strictEqual(reuse.status, 410);
        assert.match(reuse.data.message, /already been used/);
        const reusePreview = await api('GET', `/invitations/${used}`);
        assert.strictEqual(reusePreview.status, 410);

        const unknown = await api('GET', `/invitations/${'a'.repeat(64)}`);
        assert.strictEqual(unknown.status, 404);
        const malformed = await api('POST', '/invitations/not-a-token/accept', {
          body: { password: 'whatever-123' },
        });
        assert.strictEqual(malformed.status, 404);
        // The used link did not change Alice's password
        await login(people.alice.email, people.alice.password);
      });

      it('step 5-6: admin invites B straight into the project; B activates', async () => {
        const res = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: {
            firstName: 'Bob',
            lastName: 'Real',
            email: people.bob.email,
            role: 'project manager',
            projectIds: [projectId],
          },
        });
        assert.strictEqual(res.status, 201, res.raw);
        const token = tokenFrom(people.bob.email) as string;
        const accept = await api('POST', `/invitations/${token}/accept`, {
          body: { password: people.bob.password },
        });
        assert.strictEqual(accept.status, 201, accept.raw);
        sessions.bob = await login(people.bob.email, people.bob.password);
        assert.strictEqual(sessions.bob.user.role, 'project manager');

        const list = await api('GET', `/organizations/${orgId}/invitations`, {
          token: admin.token,
        });
        assert.strictEqual(list.status, 200);
        const statuses = Object.fromEntries(
          (list.data as Json[]).map((inv) => [inv.email, inv.status])
        );
        assert.deepStrictEqual(statuses, {
          [people.alice.email]: 'accepted',
          [people.bob.email]: 'accepted',
        });
      });

      it('step 7: admin adds both real users to the project', async () => {
        const res = await api('PUT', `/projects/${projectId}/members`, {
          token: admin.token,
          body: {
            members: [admin.user._id, sessions.alice.user._id, sessions.bob.user._id],
          },
        });
        assert.strictEqual(res.status, 200, res.raw);
        const ids = (res.data.project.members as Json[]).map((m) => m._id);
        assert.deepStrictEqual(
          [...ids].sort(),
          [admin.user._id, sessions.alice.user._id, sessions.bob.user._id].sort()
        );
        // Organization members list shows both as active, non-demo accounts
        const org = await api('GET', `/organizations/${orgId}`, {
          token: sessions.alice.token,
        });
        const alice = (org.data.members as Json[]).find((m) => m.email === people.alice.email);
        assert.ok(alice);
        assert.notStrictEqual(alice.isDemo, true);
      });
    });

    describe('collaboration with in-app notifications', () => {
      it('step 8-10: A creates an issue for B; B is notified and can open it', async () => {
        const emailsBefore = outbox.length;
        const bobBefore = await unread(sessions.bob);
        const res = await api('POST', '/issues', {
          token: sessions.alice.token,
          body: {
            project: projectId,
            title: 'Real collaboration issue',
            type: 'task',
            priority: 'high',
            status: 'to do',
            reporter: sessions.alice.user._id,
            assignee: sessions.bob.user._id,
          },
        });
        assert.strictEqual(res.status, 200, res.raw);
        issueId = res.data._id;
        assert.strictEqual(res.data.reporter, sessions.alice.user._id);
        assert.strictEqual(res.data.assignee, sessions.bob.user._id);

        assert.strictEqual(await unread(sessions.bob), bobBefore + 1);
        const list = await api('GET', '/notifications?limit=5', { token: sessions.bob.token });
        const latest = list.data.data[0];
        assert.strictEqual(latest.type, 'issue_assigned');
        assert.strictEqual(latest.issue, issueId);
        assert.strictEqual(latest.project, projectId);
        assert.strictEqual(latest.actor._id ?? latest.actor, sessions.alice.user._id);

        // The notification leads to an issue B can open
        const open = await api('GET', `/issues/${issueId}?projectId=${projectId}`, {
          token: sessions.bob.token,
        });
        assert.strictEqual(open.status, 200);
        assert.strictEqual(open.data.title, 'Real collaboration issue');
        // Notifications are in-app only: no email was sent
        assert.strictEqual(outbox.length, emailsBefore);
      });

      it('step 11-12: B comments and A (the reporter) is notified', async () => {
        const aliceBefore = await unread(sessions.alice);
        const bobBefore = await unread(sessions.bob);
        const res = await api('POST', `/issues/${issueId}/comments`, {
          token: sessions.bob.token,
          body: { body: 'On it — will update by Friday.' },
        });
        assert.strictEqual(res.status, 201, res.raw);
        assert.strictEqual(res.data.author._id, sessions.bob.user._id);
        assert.strictEqual(await unread(sessions.alice), aliceBefore + 1);
        assert.strictEqual(await unread(sessions.bob), bobBefore);
        const list = await api('GET', '/notifications?limit=1', { token: sessions.alice.token });
        assert.strictEqual(list.data.data[0].type, 'issue_commented');
      });

      it('step 13-14: B changes the status and A is notified', async () => {
        const aliceBefore = await unread(sessions.alice);
        const progress = (project.columns as Json[]).find((c) => !c.isDoneColumn && c.name !== 'To Do') ??
          (project.columns as Json[])[1];
        const res = await api('PATCH', `/issues/${issueId}/status`, {
          token: sessions.bob.token,
          body: {
            destinationColumnId: progress._id,
            destinationIndex: 0,
            userId: sessions.bob.user._id,
          },
        });
        assert.strictEqual(res.status, 200, res.raw);
        assert.strictEqual(await unread(sessions.alice), aliceBefore + 1);
        const list = await api('GET', '/notifications?limit=1', { token: sessions.alice.token });
        assert.strictEqual(list.data.data[0].type, 'issue_status_changed');
        assert.match(list.data.data[0].message, new RegExp(`to ${progress.name as string}`));
      });

      it('step 15: marking notifications read updates the unread count', async () => {
        const list = await api('GET', '/notifications?filter=unread', {
          token: sessions.alice.token,
        });
        const total = await unread(sessions.alice);
        assert.ok(total >= 2);
        const one = await api('PATCH', `/notifications/${list.data.data[0]._id as string}/read`, {
          token: sessions.alice.token,
        });
        assert.strictEqual(one.status, 200);
        assert.strictEqual(await unread(sessions.alice), total - 1);

        // Users can only see and change their own notifications
        const foreign = await api('PATCH', `/notifications/${list.data.data[1]._id as string}/read`, {
          token: sessions.bob.token,
        });
        assert.strictEqual(foreign.status, 404);
        assert.strictEqual(await unread(sessions.alice), total - 1);

        const all = await api('PATCH', '/notifications/read-all', { token: sessions.alice.token });
        assert.strictEqual(all.status, 200);
        assert.strictEqual(await unread(sessions.alice), 0);
        // Bob's notifications are unaffected
        assert.ok((await unread(sessions.bob)) >= 1);
      });
    });

    describe('resend, revoke and expiry', () => {
      let inviteId: string;

      it('resend issues a new link and invalidates the previous one', async () => {
        const created = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: { firstName: 'Carol', lastName: 'C', email: 'carol@example.test', role: 'member' },
        });
        assert.strictEqual(created.status, 201);
        inviteId = created.data.invitation._id;
        const first = tokenFrom('carol@example.test') as string;

        const resent = await api('POST', `/organizations/${orgId}/invitations/${inviteId}/resend`, {
          token: admin.token,
        });
        assert.strictEqual(resent.status, 200, resent.raw);
        assert.strictEqual(resent.data.invitation.sendCount, 2);
        const second = tokenFrom('carol@example.test') as string;
        assert.notStrictEqual(first, second);
        assert.strictEqual((await api('GET', `/invitations/${first}`)).status, 404);
        assert.strictEqual((await api('GET', `/invitations/${second}`)).status, 200);
      });

      it('revoked invitations cannot be used', async () => {
        const token = tokenFrom('carol@example.test') as string;
        const res = await api('DELETE', `/organizations/${orgId}/invitations/${inviteId}`, {
          token: admin.token,
        });
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.data.status, 'revoked');
        const accept = await api('POST', `/invitations/${token}/accept`, {
          body: { password: 'carol-pass-123' },
        });
        assert.strictEqual(accept.status, 410);
        assert.match(accept.data.message, /cancelled/);
        const again = await api('POST', `/organizations/${orgId}/invitations/${inviteId}/resend`, {
          token: admin.token,
        });
        assert.strictEqual(again.status, 400);
        assert.strictEqual(
          await mongoose.model('User').exists({ email: 'carol@example.test' }),
          null
        );
      });

      it('expired invitations are reported and cannot be accepted', async () => {
        const created = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: { firstName: 'Dan', lastName: 'D', email: 'dan@example.test', role: 'member' },
        });
        const token = tokenFrom('dan@example.test') as string;
        await mongoose
          .model('Invitation')
          .updateOne({ _id: created.data.invitation._id }, { expiresAt: new Date(Date.now() - 1000) });

        const preview = await api('GET', `/invitations/${token}`);
        assert.strictEqual(preview.status, 410);
        assert.match(preview.data.message, /expired/);
        const accept = await api('POST', `/invitations/${token}/accept`, {
          body: { password: 'dan-pass-1234' },
        });
        assert.strictEqual(accept.status, 410);

        const list = await api('GET', `/organizations/${orgId}/invitations`, { token: admin.token });
        const dan = (list.data as Json[]).find((inv) => inv.email === 'dan@example.test');
        assert.strictEqual(dan?.status, 'expired');

        // Inviting the same address again refreshes the expired invitation
        const reinvite = await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: { firstName: 'Dan', lastName: 'D', email: 'dan@example.test', role: 'member' },
        });
        assert.strictEqual(reinvite.status, 201, reinvite.raw);
        assert.strictEqual(reinvite.data.invitation._id, created.data.invitation._id);
        assert.strictEqual(reinvite.data.invitation.status, 'pending');
      });

      it('a link used concurrently only activates one account', async () => {
        await api('POST', `/organizations/${orgId}/invitations`, {
          token: admin.token,
          body: { firstName: 'Eve', lastName: 'E', email: 'eve@example.test', role: 'member' },
        });
        const token = tokenFrom('eve@example.test') as string;
        const results = await Promise.all(
          [1, 2, 3].map(() =>
            api('POST', `/invitations/${token}/accept`, { body: { password: 'eve-pass-1234' } })
          )
        );
        assert.strictEqual(results.filter((r) => r.status === 201).length, 1);
        assert.strictEqual(await mongoose.model('User').countDocuments({ email: 'eve@example.test' }), 1);
      });
    });

    describe('permissions', () => {
      it('step 17: members and project managers cannot manage invitations', async () => {
        const checkDenied = async (user: TestUser) => {
          const list = await api('GET', `/organizations/${orgId}/invitations`, { token: user.token });
          assert.strictEqual(list.status, 403);
          const create = await api('POST', `/organizations/${orgId}/invitations`, {
            token: user.token,
            body: { firstName: 'Z', lastName: 'Z', email: 'z@example.test', role: 'admin' },
          });
          assert.strictEqual(create.status, 403);
          const remove = await api('DELETE', `/organizations/${orgId}/members/${admin.user._id as string}`, {
            token: user.token,
          });
          assert.strictEqual(remove.status, 403);
          const role = await api('PATCH', `/organizations/${orgId}/members/${user.user._id as string}`, {
            token: user.token,
            body: { role: 'admin' },
          });
          assert.strictEqual(role.status, 403);
        };
        await Promise.all([sessions.alice, sessions.bob].map(checkDenied));
        const anonymous = await api('GET', `/organizations/${orgId}/invitations`);
        assert.strictEqual(anonymous.status, 401);
      });

      it('admins of another organization cannot see or change these invitations', async () => {
        const other = await registerUser(api, 'OtherAdmin');
        await createProjectWithMembers(api, other);
        const otherSession = await login(other.email, other.password);
        const list = await api('GET', `/organizations/${orgId}/invitations`, {
          token: otherSession.token,
        });
        assert.strictEqual(list.status, 403);
        const invitations = await api('GET', `/organizations/${orgId}/invitations`, {
          token: admin.token,
        });
        const pending = (invitations.data as Json[]).find((inv) => inv.status === 'pending');
        const revoke = await api(
          'DELETE',
          `/organizations/${otherSession.user.org._id as string}/invitations/${pending?._id as string}`,
          { token: otherSession.token }
        );
        assert.strictEqual(revoke.status, 404);
      });

      it('temporary demo organizations cannot invite people', async () => {
        const demo = await api('POST', '/users/demo');
        const res = await api('POST', `/organizations/${demo.data.user.org._id as string}/invitations`, {
          token: demo.data.token,
          body: { firstName: 'A', lastName: 'B', email: 'demo-invite@example.test', role: 'member' },
        });
        assert.strictEqual(res.status, 403);
        assert.match(res.data.message, /Demo organizations are temporary/);
      });
    });
  }
);
