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
  'issues API',
  { skip: !hasTestDatabase() && 'TEST_MONGO_URI not set' },
  () => {
    let ctx: TestContext;
    let api: ReturnType<typeof createClient>;
    let owner: TestUser;
    let outsider: TestUser;
    let project: Json;
    let projectId: string;

    before(async () => {
      ctx = await startTestApp('issues');
      api = createClient(ctx.baseUrl);
      owner = await registerUser(api, 'Owner');
      outsider = await registerUser(api, 'Outsider');
      ({ project, projectId } = await createProjectWithMembers(api, owner));
    });

    after(async () => {
      await ctx?.close();
    });

    const edit = (issue: Json, changes: Json, user = owner) =>
      api('PATCH', `/issues/${issue._id as string}`, {
        token: user.token,
        body: {
          title: issue.title,
          type: issue.type,
          priority: issue.priority,
          status: issue.status,
          reporter: owner.user._id,
          updatedFields: Object.keys(changes),
          userId: owner.user._id,
          ...changes,
        },
      });

    it('registers users and rejects duplicate emails', async () => {
      const res = await api('POST', '/users/register', {
        body: {
          firstName: 'Dup',
          lastName: 'User',
          email: owner.email.toUpperCase(),
          password: 'another-pass',
        },
      });
      assert.strictEqual(res.status, 409);
    });

    it('creates issues with and without due dates', async () => {
      const withDate = await createIssue(api, owner, projectId, {
        title: 'Has a due date',
        dueDate: '2031-03-01T00:00:00.000Z',
      });
      assert.strictEqual(withDate.dueDate, '2031-03-01T00:00:00.000Z');
      const withoutDate = await createIssue(api, owner, projectId, {
        title: 'No due date',
      });
      assert.strictEqual(withoutDate.dueDate, undefined);
    });

    it('validates new issues', async () => {
      const res = await api('POST', '/issues', {
        token: owner.token,
        body: {
          project: projectId,
          title: '   ',
          type: 'task',
          priority: 'medium',
          status: 'to do',
          reporter: owner.user._id,
        },
      });
      assert.strictEqual(res.status, 400);
      const badDate = await api('POST', '/issues', {
        token: owner.token,
        body: {
          project: projectId,
          title: 'Bad date',
          type: 'task',
          priority: 'medium',
          status: 'to do',
          reporter: owner.user._id,
          dueDate: 'tomorrow',
        },
      });
      assert.strictEqual(badDate.status, 400);
    });

    it('blocks creating issues in projects the user is not a member of', async () => {
      const res = await api('POST', '/issues', {
        token: outsider.token,
        body: {
          project: projectId,
          title: 'Sneaky',
          type: 'task',
          priority: 'medium',
          status: 'to do',
          reporter: outsider.user._id,
        },
      });
      assert.strictEqual(res.status, 403);
    });

    it('edits fields, sets and clears the due date', async () => {
      const issue = await createIssue(api, owner, projectId, {
        title: 'Editable',
      });
      const updated = await edit(issue, {
        title: 'Edited title',
        priority: 'high',
        dueDate: '2032-05-05T00:00:00.000Z',
      });
      assert.strictEqual(updated.status, 200);
      assert.strictEqual(updated.data.title, 'Edited title');
      assert.strictEqual(updated.data.priority, 'high');
      assert.strictEqual(updated.data.dueDate, '2032-05-05T00:00:00.000Z');
      const cleared = await edit(updated.data as Json, { dueDate: null });
      assert.strictEqual(cleared.data.dueDate, undefined);
      const denied = await edit(issue, { title: 'Hijack' }, outsider);
      assert.strictEqual(denied.status, 403);
    });

    it('moves issues between columns and tracks completion', async () => {
      const issue = await createIssue(api, owner, projectId, {
        title: 'Mover',
      });
      const columns = project.columns as Json[];
      const done = columns.find((c) => c.isDoneColumn) as Json;
      const moved = await api(
        'PATCH',
        `/issues/${issue._id as string}/status`,
        {
          token: owner.token,
          body: {
            destinationColumnId: done._id,
            destinationIndex: 0,
            userId: owner.user._id,
          },
        }
      );
      assert.strictEqual(moved.status, 200);
      assert.strictEqual(moved.data.status, 'done');
      assert.ok(moved.data.completedAt);
      const back = await edit(moved.data as Json, { status: 'to do' });
      assert.strictEqual(back.data.status, 'to do');
      assert.strictEqual(back.data.completedAt, undefined);
    });

    it('keeps issues created before these features working', async () => {
      // Simulates an old record without dueDate / importSource fields
      const legacy = await createIssue(api, owner, projectId, {
        title: 'Legacy',
      });
      await mongoose
        .model('Issue')
        .updateOne(
          { _id: legacy._id },
          { $unset: { dueDate: '', importSource: '' } }
        );
      const res = await api(
        'GET',
        `/issues/${legacy._id as string}?projectId=${projectId}`,
        { token: owner.token }
      );
      assert.strictEqual(res.status, 200);
      const updated = await edit(res.data as Json, { priority: 'low' });
      assert.strictEqual(updated.status, 200);
      const comments = await api(
        'GET',
        `/issues/${legacy._id as string}/comments`,
        { token: owner.token }
      );
      assert.deepStrictEqual(comments.data, []);
    });

    it('exposes a health check', async () => {
      const res = await api('GET', '/health');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.status, 'ok');
    });
  }
);
