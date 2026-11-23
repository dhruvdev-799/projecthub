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
  'comments and notifications',
  { skip: !hasTestDatabase() && 'TEST_MONGO_URI not set' },
  () => {
    let ctx: TestContext;
    let api: ReturnType<typeof createClient>;
    let owner: TestUser;
    let member: TestUser;
    let outsider: TestUser;
    let project: Json;
    let projectId: string;
    let issue: Json;

    before(async () => {
      ctx = await startTestApp('comments');
      api = createClient(ctx.baseUrl);
      owner = await registerUser(api, 'Owner');
      member = await registerUser(api, 'Member');
      outsider = await registerUser(api, 'Outsider');
      ({ project, projectId } = await createProjectWithMembers(api, owner, [
        { user: member, role: 'member' },
      ]));
      issue = await createIssue(api, owner, projectId, {
        title: 'Discuss me',
      });
    });

    after(async () => {
      await ctx?.close();
    });

    const unread = async (user: TestUser) =>
      (await api('GET', '/notifications/unread-count', { token: user.token }))
        .data.count as number;

    describe('comments', () => {
      let commentId = '';

      it('rejects empty and too long comments', async () => {
        const empty = await api('POST', `/issues/${issue._id}/comments`, {
          token: owner.token,
          body: { body: '   ' },
        });
        assert.strictEqual(empty.status, 400);
        const long = await api('POST', `/issues/${issue._id}/comments`, {
          token: owner.token,
          body: { body: 'x'.repeat(5001) },
        });
        assert.strictEqual(long.status, 400);
      });

      it('creates a comment with author details', async () => {
        const res = await api('POST', `/issues/${issue._id}/comments`, {
          token: owner.token,
          body: { body: '  First comment  ' },
        });
        assert.strictEqual(res.status, 201);
        assert.strictEqual(res.data.body, 'First comment');
        assert.strictEqual(res.data.author.firstName, 'Owner');
        assert.strictEqual(res.data.canEdit, true);
        commentId = res.data._id;
      });

      it('lists comments in chronological order for members', async () => {
        await api('POST', `/issues/${issue._id}/comments`, {
          token: member.token,
          body: { body: 'Second comment' },
        });
        const res = await api('GET', `/issues/${issue._id}/comments`, {
          token: member.token,
        });
        assert.strictEqual(res.status, 200);
        assert.deepStrictEqual(
          res.data.map((c: Json) => c.body),
          ['First comment', 'Second comment']
        );
        // The member may not edit the owner's comment
        assert.strictEqual(res.data[0].canEdit, false);
        assert.strictEqual(res.data[0].canDelete, false);
      });

      it('blocks non-members from reading or writing comments', async () => {
        const read = await api('GET', `/issues/${issue._id}/comments`, {
          token: outsider.token,
        });
        assert.strictEqual(read.status, 403);
        const write = await api('POST', `/issues/${issue._id}/comments`, {
          token: outsider.token,
          body: { body: 'Let me in' },
        });
        assert.strictEqual(write.status, 403);
        const noToken = await api('GET', `/issues/${issue._id}/comments`);
        assert.strictEqual(noToken.status, 401);
      });

      it('only lets the author edit a comment', async () => {
        const forbidden = await api(
          'PATCH',
          `/issues/${issue._id}/comments/${commentId}`,
          { token: member.token, body: { body: 'Hijacked' } }
        );
        assert.strictEqual(forbidden.status, 403);
        const ok = await api(
          'PATCH',
          `/issues/${issue._id}/comments/${commentId}`,
          { token: owner.token, body: { body: 'Edited comment' } }
        );
        assert.strictEqual(ok.status, 200);
        assert.strictEqual(ok.data.body, 'Edited comment');
        assert.ok(ok.data.editedAt);
      });

      it('lets the author or a manager delete, but not other members', async () => {
        const memberComment = await api(
          'POST',
          `/issues/${issue._id}/comments`,
          { token: member.token, body: { body: 'Delete me' } }
        );
        const ownerComment = await api(
          'POST',
          `/issues/${issue._id}/comments`,
          { token: owner.token, body: { body: 'Owner only' } }
        );
        const denied = await api(
          'DELETE',
          `/issues/${issue._id}/comments/${ownerComment.data._id as string}`,
          { token: member.token }
        );
        assert.strictEqual(denied.status, 403);
        // Owner is an admin, so may remove the member's comment
        const removed = await api(
          'DELETE',
          `/issues/${issue._id}/comments/${memberComment.data._id as string}`,
          { token: owner.token }
        );
        assert.strictEqual(removed.status, 200);
        const missing = await api(
          'DELETE',
          `/issues/${issue._id}/comments/${memberComment.data._id as string}`,
          { token: owner.token }
        );
        assert.strictEqual(missing.status, 404);
      });
    });

    describe('notifications', () => {
      it('notifies the assignee once, but not the actor', async () => {
        const memberCountBefore = await unread(member);
        const ownerBefore = await unread(owner);
        const updated = await api('PATCH', `/issues/${issue._id}`, {
          token: owner.token,
          body: {
            title: issue.title,
            type: issue.type,
            priority: issue.priority,
            status: 'to do',
            reporter: owner.user._id,
            assignee: member.user._id,
            updatedFields: ['assignee'],
            userId: owner.user._id,
          },
        });
        assert.strictEqual(updated.status, 200);
        assert.strictEqual(await unread(member), memberCountBefore + 1);
        assert.strictEqual(await unread(owner), ownerBefore);

        // Saving again without changing the assignee does not re-notify
        await api('PATCH', `/issues/${issue._id}`, {
          token: owner.token,
          body: {
            title: issue.title,
            type: issue.type,
            priority: 'high',
            status: 'to do',
            reporter: owner.user._id,
            assignee: member.user._id,
            updatedFields: ['priority'],
            userId: owner.user._id,
          },
        });
        assert.strictEqual(await unread(member), memberCountBefore + 1);
      });

      it('rejects assigning someone outside the project', async () => {
        const res = await api('PATCH', `/issues/${issue._id}`, {
          token: owner.token,
          body: {
            title: issue.title,
            type: issue.type,
            priority: issue.priority,
            status: 'to do',
            reporter: owner.user._id,
            assignee: outsider.user._id,
            updatedFields: ['assignee'],
            userId: owner.user._id,
          },
        });
        assert.strictEqual(res.status, 400);
      });

      it('notifies assignee and reporter when the status column changes', async () => {
        const memberBefore = await unread(member);
        const ownerBefore = await unread(owner);
        const done = (project.columns as Json[]).find((c) => c.isDoneColumn);
        // The member moves the issue: the owner (reporter) is notified
        const res = await api('PATCH', `/issues/${issue._id}/status`, {
          token: member.token,
          body: {
            destinationColumnId: done?._id,
            destinationIndex: 0,
            userId: member.user._id,
          },
        });
        assert.strictEqual(res.status, 200);
        assert.strictEqual(await unread(owner), ownerBefore + 1);
        // The member made the change, so is not notified about it
        assert.strictEqual(await unread(member), memberBefore);

        const list = await api('GET', '/notifications?limit=5', {
          token: owner.token,
        });
        const latest = list.data.data[0];
        assert.strictEqual(latest.type, 'issue_status_changed');
        assert.match(latest.message, /moved .* to Done/);
        assert.strictEqual(latest.issue, issue._id);
        assert.strictEqual(latest.project, projectId);
      });

      it('does not notify when an issue is reordered within its column', async () => {
        const ownerBefore = await unread(owner);
        const done = (project.columns as Json[]).find((c) => c.isDoneColumn);
        await api('PATCH', `/issues/${issue._id}/status`, {
          token: member.token,
          body: {
            destinationColumnId: done?._id,
            destinationIndex: 0,
            userId: member.user._id,
          },
        });
        assert.strictEqual(await unread(owner), ownerBefore);
      });

      it('notifies other participants about comments, never the author', async () => {
        const ownerBefore = await unread(owner);
        const memberBefore = await unread(member);
        await api('POST', `/issues/${issue._id}/comments`, {
          token: member.token,
          body: { body: 'Ready for review' },
        });
        assert.strictEqual(await unread(owner), ownerBefore + 1);
        assert.strictEqual(await unread(member), memberBefore);
      });

      it('lets only the recipient mark a notification as read', async () => {
        const list = await api('GET', '/notifications?filter=unread', {
          token: owner.token,
        });
        const target = list.data.data[0];
        const stolen = await api(
          'PATCH',
          `/notifications/${target._id as string}/read`,
          { token: member.token }
        );
        assert.strictEqual(stolen.status, 404);

        const ownerCountBefore = await unread(owner);
        const marked = await api(
          'PATCH',
          `/notifications/${target._id as string}/read`,
          { token: owner.token }
        );
        assert.strictEqual(marked.status, 200);
        assert.strictEqual(marked.data.read, true);
        assert.ok(marked.data.readAt);
        assert.strictEqual(await unread(owner), ownerCountBefore - 1);
      });

      it('marks all as read and paginates history', async () => {
        const res = await api('PATCH', '/notifications/read-all', {
          token: owner.token,
        });
        assert.strictEqual(res.status, 200);
        assert.strictEqual(await unread(owner), 0);

        const page1 = await api('GET', '/notifications?limit=1', {
          token: owner.token,
        });
        assert.strictEqual(page1.data.data.length, 1);
        assert.ok(page1.data.nextCursor);
        const page2 = await api(
          'GET',
          `/notifications?limit=1&before=${page1.data.nextCursor as string}`,
          { token: owner.token }
        );
        assert.notStrictEqual(page2.data.data[0]._id, page1.data.data[0]._id);
      });

      it('removes comments and notifications when the issue is deleted', async () => {
        const res = await api(
          'DELETE',
          `/issues/${issue._id}?userId=${owner.user._id as string}`,
          { token: owner.token }
        );
        assert.strictEqual(res.status, 200);
        const list = await api('GET', '/notifications?limit=50', {
          token: member.token,
        });
        assert.strictEqual(
          list.data.data.filter((n: Json) => n.issue === issue._id).length,
          0
        );
        const comments = await api('GET', `/issues/${issue._id}/comments`, {
          token: owner.token,
        });
        assert.strictEqual(comments.status, 404);
      });

      it('blocks issue access for non-members', async () => {
        const other = await createIssue(api, owner, projectId);
        const read = await api(
          'GET',
          `/issues/${other._id as string}?projectId=${projectId}`,
          { token: outsider.token }
        );
        assert.strictEqual(read.status, 403);
        const del = await api(
          'DELETE',
          `/issues/${other._id as string}?userId=${
            outsider.user._id as string
          }`,
          { token: outsider.token }
        );
        assert.strictEqual(del.status, 403);
      });
    });
  }
);
