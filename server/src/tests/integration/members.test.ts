import 'module-alias/register';
import assert from 'node:assert';
import { after, before, describe, it } from 'node:test';

import mongoose from 'mongoose';

import {
  createClient,
  createIssue,
  createProjectWithMembers,
  hasTestDatabase,
  Json,
  registerUser,
  startTestApp,
  TestContext,
  TestUser,
} from '../helpers/testApp';

describe(
  'organization and project member management',
  { skip: !hasTestDatabase() && 'TEST_MONGO_URI not set' },
  () => {
    let ctx: TestContext;
    let api: ReturnType<typeof createClient>;
    let admin: TestUser;
    let manager: TestUser;
    let member: TestUser;
    let outsider: TestUser;
    let orgId: string;
    let projectId: string;

    before(async () => {
      ctx = await startTestApp('members');
      api = createClient(ctx.baseUrl);
      admin = await registerUser(api, 'Admin');
      manager = await registerUser(api, 'Manager');
      member = await registerUser(api, 'Member');
      outsider = await registerUser(api, 'Outsider');
      ({ orgId, projectId } = await createProjectWithMembers(api, admin, [
        { user: manager, role: 'project manager' },
        { user: member, role: 'member' },
      ]));
    });

    after(async () => {
      await ctx?.close();
    });

    const orgMembers = async (user = admin) =>
      (await api('GET', `/organizations/${orgId}`, { token: user.token })).data
        .members as Json[];

    describe('reading', () => {
      it('lets organization members view members without secrets', async () => {
        const members = await orgMembers(member);
        assert.strictEqual(members.length, 3);
        members.forEach((m) => {
          assert.strictEqual(m.password, undefined);
          assert.strictEqual(m.passwordResetTokenHash, undefined);
        });
      });

      it('hides organizations and users from outsiders', async () => {
        const org = await api('GET', `/organizations/${orgId}`, {
          token: outsider.token,
        });
        assert.strictEqual(org.status, 404);
        const user = await api('GET', `/users/${member.user._id as string}`, {
          token: outsider.token,
        });
        assert.strictEqual(user.status, 404);
        const colleague = await api('GET', `/users/${member.user._id as string}`, {
          token: admin.token,
        });
        assert.strictEqual(colleague.status, 200);
      });
    });

    describe('profile and onboarding protection', () => {
      it('only lets users edit their own profile, and only safe fields', async () => {
        const other = await api('PATCH', `/users/${member.user._id as string}/profile`, {
          token: manager.token,
          body: { firstName: 'Hacked', lastName: 'User', position: 'x' },
        });
        assert.strictEqual(other.status, 403);
        const self = await api('PATCH', `/users/${member.user._id as string}/profile`, {
          token: member.token,
          body: {
            firstName: 'Member',
            lastName: 'User',
            position: 'Developer',
            role: 'admin',
            email: 'stolen@example.test',
          },
        });
        assert.strictEqual(self.status, 200);
        assert.strictEqual(self.data.position, 'Developer');
        assert.strictEqual(self.data.role, 'member');
        assert.strictEqual(self.data.email, member.email);
      });

      it('only lets a user create their own organization once', async () => {
        const forOther = await api('PATCH', `/users/${outsider.user._id as string}/org`, {
          token: member.token,
          body: { org: 'Fake', position: 'x', role: 'admin' },
        });
        assert.strictEqual(forOther.status, 403);
        const again = await api('PATCH', `/users/${member.user._id as string}/org`, {
          token: member.token,
          body: { org: 'Second org', position: 'x', role: 'admin' },
        });
        assert.strictEqual(again.status, 409);
      });
    });

    describe('roles', () => {
      it('only admins can change roles, and only the role is changed', async () => {
        const byManager = await api('PATCH', `/users/${member.user._id as string}/role`, {
          token: manager.token,
          body: { role: 'admin' },
        });
        assert.strictEqual(byManager.status, 403);
        const invalid = await api('PATCH', `/users/${member.user._id as string}/role`, {
          token: admin.token,
          body: { role: 'owner' },
        });
        assert.strictEqual(invalid.status, 400);
        const ok = await api('PATCH', `/users/${member.user._id as string}/role`, {
          token: admin.token,
          body: { role: 'project manager', email: 'changed@example.test' },
        });
        assert.strictEqual(ok.status, 200);
        assert.strictEqual(ok.data.role, 'project manager');
        assert.strictEqual(ok.data.email, member.email);
        await api('PATCH', `/organizations/${orgId}/members/${member.user._id as string}`, {
          token: admin.token,
          body: { role: 'member' },
        });
      });

      it('never leaves the organization without an admin', async () => {
        const res = await api('PATCH', `/organizations/${orgId}/members/${admin.user._id as string}`, {
          token: admin.token,
          body: { role: 'member' },
        });
        assert.strictEqual(res.status, 400);
        assert.match(res.data.message, /at least one admin/);
      });

      it('lets admins update positions; others cannot', async () => {
        const res = await api('PATCH', `/organizations/${orgId}/members/${manager.user._id as string}`, {
          token: admin.token,
          body: { position: 'Delivery Lead' },
        });
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.data.position, 'Delivery Lead');
        const denied = await api('PATCH', `/organizations/${orgId}/members/${manager.user._id as string}`, {
          token: member.token,
          body: { position: 'Nope' },
        });
        assert.strictEqual(denied.status, 403);
      });
    });

    describe('adding members', () => {
      it('adds an existing account that has no organization', async () => {
        const res = await api('POST', `/organizations/${orgId}/members`, {
          token: admin.token,
          body: { email: outsider.email.toUpperCase(), role: 'member', position: 'QA' },
        });
        assert.strictEqual(res.status, 201, res.raw);
        assert.strictEqual(res.data.status, 'added');
        assert.strictEqual((await orgMembers()).length, 4);
        const again = await api('POST', `/organizations/${orgId}/members`, {
          token: admin.token,
          body: { email: outsider.email, role: 'member', position: 'QA' },
        });
        assert.strictEqual(again.status, 409);
      });

      it('never creates an account for an unknown email address', async () => {
        const res = await api('POST', `/organizations/${orgId}/members`, {
          token: admin.token,
          body: { email: 'newbie@example.test', role: 'member', position: 'Intern' },
        });
        assert.strictEqual(res.status, 404);
        assert.match(res.data.message, /Send an invitation instead/);
        const User = mongoose.model('User');
        assert.strictEqual(await User.exists({ email: 'newbie@example.test' }), null);
      });

      it('only admins can add members', async () => {
        const res = await api('POST', `/organizations/${orgId}/members`, {
          token: manager.token,
          body: { email: 'x@example.test', firstName: 'X', lastName: 'Y', role: 'member', position: 'x' },
        });
        assert.strictEqual(res.status, 403);
      });

      it('does not let temporary demo organizations add people', async () => {
        const demo = await api('POST', '/users/demo');
        const res = await api('POST', `/organizations/${demo.data.user.org._id as string}/members`, {
          token: demo.data.token,
          body: { email: 'someone@example.test', firstName: 'A', lastName: 'B', role: 'member', position: 'x' },
        });
        assert.strictEqual(res.status, 403);
        assert.match(res.data.message, /Demo organizations are temporary/);
      });
    });

    describe('project members', () => {
      it('lets managers set project members from the organization only', async () => {
        const outsiderId = outsider.user._id as string;
        const byMember = await api('PUT', `/projects/${projectId}/members`, {
          token: member.token,
          body: { members: [admin.user._id, member.user._id] },
        });
        assert.strictEqual(byMember.status, 403);

        const foreign = await registerUser(api, 'Foreign');
        const invalid = await api('PUT', `/projects/${projectId}/members`, {
          token: manager.token,
          body: { members: [admin.user._id, foreign.user._id] },
        });
        assert.strictEqual(invalid.status, 400);
        const empty = await api('PUT', `/projects/${projectId}/members`, {
          token: manager.token,
          body: { members: [] },
        });
        assert.strictEqual(empty.status, 400);

        const res = await api('PUT', `/projects/${projectId}/members`, {
          token: manager.token,
          body: {
            members: [admin.user._id, manager.user._id, member.user._id, outsiderId],
          },
        });
        assert.strictEqual(res.status, 200, res.raw);
        assert.strictEqual(res.data.project.members.length, 4);
        // The newly added member can now open the project
        const access = await api('GET', `/projects/${projectId}?userId=${outsiderId}`, {
          token: outsider.token,
        });
        assert.strictEqual(access.status, 200);
      });

      it('unassigns issues of people removed from a project', async () => {
        const issue = await createIssue(api, admin, projectId, {
          assignee: outsider.user._id,
        });
        const res = await api('PUT', `/projects/${projectId}/members`, {
          token: admin.token,
          body: { members: [admin.user._id, manager.user._id, member.user._id] },
        });
        assert.strictEqual(res.data.issuesUnassigned, 1);
        const updated = await mongoose.model('Issue').findById(issue._id).lean<Json>();
        assert.strictEqual(updated?.assignee, undefined);
      });
    });

    describe('removing members', () => {
      it('cannot remove yourself and only admins can remove', async () => {
        const self = await api('DELETE', `/organizations/${orgId}/members/${admin.user._id as string}`, {
          token: admin.token,
        });
        assert.strictEqual(self.status, 400);
        const byManager = await api('DELETE', `/organizations/${orgId}/members/${member.user._id as string}`, {
          token: manager.token,
        });
        assert.strictEqual(byManager.status, 403);
      });

      it('removes a member safely: issues kept but unassigned, access revoked', async () => {
        const issue = await createIssue(api, admin, projectId, {
          title: 'Owned by member',
          assignee: member.user._id,
        });
        const res = await api('DELETE', `/organizations/${orgId}/members/${member.user._id as string}`, {
          token: admin.token,
        });
        assert.strictEqual(res.status, 200, res.raw);
        assert.ok(res.data.issuesUnassigned >= 1);

        const kept = await mongoose.model('Issue').findById(issue._id).lean<Json>();
        assert.ok(kept, 'issue still exists');
        assert.strictEqual(kept.assignee, undefined);

        const project = await api('GET', `/projects/${projectId}?userId=${admin.user._id as string}`, {
          token: admin.token,
        });
        assert.ok(!(project.data.members as Json[]).some((m) => m._id === member.user._id));
        assert.ok(!(await orgMembers()).some((m) => m._id === member.user._id));

        const lockedOut = await api('GET', `/projects/${projectId}?userId=${member.user._id as string}`, {
          token: member.token,
        });
        assert.strictEqual(lockedOut.status, 404);
        const me = await api('GET', `/users/${member.user._id as string}`, {
          token: member.token,
        });
        assert.strictEqual(me.data.org, undefined);
        assert.strictEqual(me.data.completedWelcome, false);
      });

      it('keeps a member on projects whose only member is removed', async () => {
        // A project that only the outsider (now an org member) belongs to
        const Project = mongoose.model('Project');
        const solo = await createIssue(api, admin, projectId);
        assert.ok(solo);
        await Project.updateOne({ _id: projectId }, { $set: { members: [outsider.user._id] } });
        const res = await api('DELETE', `/organizations/${orgId}/members/${outsider.user._id as string}`, {
          token: admin.token,
        });
        assert.strictEqual(res.status, 200, res.raw);
        const remaining = await Project.findById(projectId).lean<Json>();
        assert.deepStrictEqual(
          (remaining?.members as mongoose.Types.ObjectId[]).map(String),
          [admin.user._id]
        );
      });
    });
  }
);
