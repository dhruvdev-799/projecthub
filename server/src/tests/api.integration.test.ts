/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
// Response bodies are untyped JSON, so `any` access is expected in this file.
/*
API integration tests. They run against a live server and are skipped unless
TEST_API_URL is set, e.g.

  TEST_API_URL=http://localhost:3000/api npm test

They only use a freshly generated demo account, whose data MongoDB deletes
automatically after ~12.5 hours, so existing user data is never touched.
*/
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

type FetchResponse = { status: number; text: () => Promise<string> };
declare const fetch: (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string }
) => Promise<FetchResponse>;

const BASE = process.env.TEST_API_URL;

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

let token = '';

const api = async (method: string, path: string, body?: unknown) => {
  const res = await fetch(`${BASE as string}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: Json = {};
  try {
    data = JSON.parse(text) as Json;
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
};

describe('API integration', { skip: !BASE && 'TEST_API_URL not set' }, () => {
  let user: Json = {};
  let project: Json = {};
  let setup: Promise<void> | null = null;

  // Creates one demo account shared by all tests (lazily, once)
  const ready = () => {
    setup ??= (async () => {
      const demo = await api('POST', '/users/demo');
      assert.equal(demo.status, 200);
      token = demo.data.token as string;
      user = demo.data.user as Json;
      const projects = await api(
        'GET',
        `/org/${user.org._id as string}/projects?userId=${user._id as string}`
      );
      [project] = projects.data.projects as Json[];
    })();
    return setup;
  };

  const getProject = async () =>
    (
      await api(
        'GET',
        `/projects/${project._id as string}?userId=${user._id as string}`
      )
    ).data;

  describe('due dates', () => {
    let issueId = '';

    it('creates an issue with a due date', async () => {
      await ready();
      const res = await api('POST', '/issues', {
        project: project._id,
        title: 'Due date test',
        type: 'task',
        priority: 'high',
        status: 'to do',
        reporter: user._id,
        dueDate: '2030-06-15T00:00:00.000Z',
        isDemo: true,
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.dueDate, '2030-06-15T00:00:00.000Z');
      issueId = res.data._id as string;
    });

    it('rejects an invalid due date on create', async () => {
      await ready();
      const res = await api('POST', '/issues', {
        project: project._id,
        title: 'Bad date',
        type: 'task',
        priority: 'low',
        status: 'to do',
        reporter: user._id,
        dueDate: 'next friday',
        isDemo: true,
      });
      assert.equal(res.status, 400);
      assert.match(JSON.stringify(res.data), /Due date must be a valid date/);
    });

    const update = (dueDate: unknown) =>
      api('PATCH', `/issues/${issueId}`, {
        title: 'Due date test',
        type: 'task',
        priority: 'high',
        status: 'to do',
        reporter: user._id,
        dueDate,
        updatedFields: ['dueDate'],
        userId: user._id,
      });

    it('edits and clears the due date', async () => {
      const changed = await update('2031-01-02T00:00:00.000Z');
      assert.equal(changed.status, 200);
      assert.equal(changed.data.dueDate, '2031-01-02T00:00:00.000Z');

      const cleared = await update(null);
      assert.equal(cleared.status, 200);
      assert.equal(cleared.data.dueDate, undefined);
    });

    it('rejects an out-of-range due date on update', async () => {
      const res = await update('1990-01-01T00:00:00.000Z');
      assert.equal(res.status, 400);
    });

    it('keeps existing issues without a due date working', async () => {
      const current = await getProject();
      const legacy = (current.columns as Json[])
        .flatMap((col) => col.issues as Json[])
        .find((issue) => issue._id !== issueId);
      assert.ok(legacy);
      assert.equal(legacy.dueDate, undefined);

      const res = await api('PATCH', `/issues/${legacy._id as string}`, {
        title: legacy.title,
        type: legacy.type,
        priority: 'low',
        status: legacy.status,
        reporter: legacy.reporter,
        updatedFields: ['priority'],
        userId: user._id,
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.dueDate, undefined);
    });
  });

  describe('board columns regression', () => {
    it('creates, renames, reorders and deletes a column without losing issues', async () => {
      await ready();
      const before = await getProject();
      const issueCount = (before.columns as Json[]).reduce(
        (sum, col) => sum + (col.issues as Json[]).length,
        0
      );
      const cols = `/projects/${project._id as string}/columns`;

      const created = await api('POST', cols, { name: 'Testing' });
      assert.equal(created.status, 201);
      const testing = (created.data.columns as Json[]).at(-1) as Json;

      const duplicate = await api('POST', cols, { name: 'testing' });
      assert.equal(duplicate.status, 409);

      const renamed = await api('PATCH', `${cols}/${testing._id as string}`, {
        name: 'QA',
      });
      assert.equal(renamed.status, 200);

      const todo = (renamed.data.columns as Json[])[0];
      const moved = await api(
        'PATCH',
        `/issues/${(todo.issues as Json[])[0]._id as string}/status`,
        {
          destinationColumnId: testing._id,
          destinationIndex: 0,
          userId: user._id,
        }
      );
      assert.equal(moved.status, 200);
      assert.equal(moved.data.status, 'qa');

      const ids = (renamed.data.columns as Json[]).map(
        (col) => col._id as string
      );
      const reordered = await api('PATCH', `${cols}/order`, {
        columnIds: [...ids].reverse(),
      });
      assert.equal(reordered.status, 200);

      const deleted = await api(
        'DELETE',
        `${cols}/${testing._id as string}?moveTo=${todo._id as string}`
      );
      assert.equal(deleted.status, 200);

      const after = await getProject();
      const afterCount = (after.columns as Json[]).reduce(
        (sum, col) => sum + (col.issues as Json[]).length,
        0
      );
      assert.equal(afterCount, issueCount);
      assert.deepEqual(
        (after.columns as Json[]).map((col) => col._id as string),
        [...ids].reverse().filter((colId) => colId !== testing._id)
      );
    });
  });
});
