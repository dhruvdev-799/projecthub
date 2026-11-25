import 'module-alias/register';
import assert from 'node:assert';
import { after, before, describe, it } from 'node:test';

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
  'board columns',
  { skip: !hasTestDatabase() && 'TEST_MONGO_URI not set' },
  () => {
    let ctx: TestContext;
    let api: ReturnType<typeof createClient>;
    let admin: TestUser;
    let member: TestUser;
    let projectId: string;
    let cols: string;

    before(async () => {
      ctx = await startTestApp('columns');
      api = createClient(ctx.baseUrl);
      admin = await registerUser(api, 'Admin');
      member = await registerUser(api, 'Member');
      ({ projectId } = await createProjectWithMembers(api, admin, [
        { user: member, role: 'member' },
      ]));
      cols = `/projects/${projectId}/columns`;
    });

    after(async () => {
      await ctx?.close();
    });

    const board = async () =>
      (
        await api('GET', `/projects/${projectId}?userId=${admin.user._id as string}`, {
          token: admin.token,
        })
      ).data as Json;

    it('creates, validates and renames columns (managers only)', async () => {
      assert.strictEqual(
        (await api('POST', cols, { token: member.token, body: { name: 'QA' } })).status,
        403
      );
      const created = await api('POST', cols, { token: admin.token, body: { name: '  QA  ' } });
      assert.strictEqual(created.status, 201);
      assert.strictEqual(created.data.columns.at(-1).name, 'QA');
      assert.strictEqual(
        (await api('POST', cols, { token: admin.token, body: { name: 'qa' } })).status,
        409
      );
      assert.strictEqual(
        (await api('POST', cols, { token: admin.token, body: { name: '' } })).status,
        400
      );
      const qa = created.data.columns.at(-1) as Json;
      const renamed = await api('PATCH', `${cols}/${qa._id as string}`, {
        token: admin.token,
        body: { name: 'Testing' },
      });
      assert.strictEqual(renamed.status, 200);
      assert.ok((renamed.data.columns as Json[]).some((c) => c.name === 'Testing'));
    });

    it('reorders columns without changing any issue', async () => {
      const issue = await createIssue(api, admin, projectId, { title: 'Stays put' });
      const original = await board();
      const ids = (original.columns as Json[]).map((c) => c._id as string);
      const reversed = [...ids].reverse();
      const res = await api('PATCH', `${cols}/order`, {
        token: admin.token,
        body: { columnIds: reversed },
      });
      assert.strictEqual(res.status, 200);
      const reordered = await board();
      assert.deepStrictEqual(
        (reordered.columns as Json[]).map((c) => c._id),
        reversed
      );
      const todo = (reordered.columns as Json[]).find((c) => c.name === 'To Do') as Json;
      assert.ok((todo.issues as Json[]).some((i) => i._id === issue._id && i.status === 'to do'));
      assert.strictEqual(
        (await api('PATCH', `${cols}/order`, { token: admin.token, body: { columnIds: ids.slice(1) } })).status,
        400
      );
    });

    it('deletes a populated column by moving its issues, never deleting them', async () => {
      const columns = (await board()).columns as Json[];
      const testing = columns.find((c) => c.name === 'Testing') as Json;
      const todo = columns.find((c) => c.name === 'To Do') as Json;
      const issue = await createIssue(api, admin, projectId, {
        title: 'In testing',
        columnId: testing._id,
      });
      assert.strictEqual(
        (await api('DELETE', `${cols}/${testing._id as string}`, { token: admin.token })).status,
        400
      );
      const done = columns.find((c) => c.isDoneColumn) as Json;
      assert.strictEqual(
        (await api('DELETE', `${cols}/${done._id as string}`, { token: admin.token })).status,
        400
      );
      const res = await api(
        'DELETE',
        `${cols}/${testing._id as string}?moveTo=${todo._id as string}`,
        { token: admin.token }
      );
      assert.strictEqual(res.status, 200);
      const moved = (res.data.columns as Json[]).find((c) => c._id === todo._id) as Json;
      assert.ok((moved.issues as Json[]).some((i) => i._id === issue._id && i.status === 'to do'));
    });
  }
);
