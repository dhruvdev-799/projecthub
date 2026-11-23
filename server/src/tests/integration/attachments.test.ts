import 'module-alias/register';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import {
  createClient,
  createIssue,
  createProjectWithMembers,
  fileForm,
  hasTestDatabase,
  Json,
  registerUser,
  startTestApp,
  TestContext,
  TestUser,
} from '../helpers/testApp';

const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

const listFiles = (dir: string): string[] => {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) =>
      (entry.isDirectory()
        ? listFiles(path.join(dir, entry.name))
        : [path.join(dir, entry.name)])
    );
};

describe(
  'issue attachments',
  { skip: !hasTestDatabase() && 'TEST_MONGO_URI not set' },
  () => {
    let ctx: TestContext;
    let api: ReturnType<typeof createClient>;
    let owner: TestUser;
    let member: TestUser;
    let outsider: TestUser;
    let projectId: string;
    let issue: Json;
    let uploadDir: string;

    before(async () => {
      process.env.MAX_UPLOAD_SIZE_MB = '1';
      ctx = await startTestApp('attachments');
      uploadDir = process.env.UPLOAD_DIR as string;
      api = createClient(ctx.baseUrl);
      owner = await registerUser(api, 'Owner');
      member = await registerUser(api, 'Member');
      outsider = await registerUser(api, 'Outsider');
      ({ projectId } = await createProjectWithMembers(api, owner, [
        { user: member, role: 'member' },
      ]));
      issue = await createIssue(api, owner, projectId);
    });

    after(async () => {
      await ctx?.close();
      fs.rmSync(uploadDir, { recursive: true, force: true });
    });

    const upload = (
      user: TestUser,
      content: string | Buffer,
      name: string,
      type: string
    ) =>
      api('POST', `/issues/${issue._id as string}/attachments`, {
        token: user.token,
        form: fileForm('file', content, name, type),
      });

    let attachmentId = '';

    it('uploads an allowed file and returns safe metadata only', async () => {
      const res = await upload(
        member,
        'hello attachment',
        'notes.txt',
        'text/plain'
      );
      assert.strictEqual(res.status, 201, res.raw);
      assert.strictEqual(res.data.fileName, 'notes.txt');
      assert.strictEqual(res.data.size, 16);
      assert.strictEqual(res.data.mimeType, 'text/plain');
      assert.strictEqual(res.data.storageKey, undefined);
      assert.strictEqual(res.data.canDelete, true);
      assert.doesNotMatch(res.raw, /uploads|\/tmp|\\\\/);
      attachmentId = res.data._id;
    });

    it('lists attachments for project members only', async () => {
      const res = await api(
        'GET',
        `/issues/${issue._id as string}/attachments`,
        {
          token: owner.token,
        }
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.length, 1);
      const denied = await api(
        'GET',
        `/issues/${issue._id as string}/attachments`,
        { token: outsider.token }
      );
      assert.strictEqual(denied.status, 403);
    });

    it('downloads the exact content with safe headers', async () => {
      const res = await api(
        'GET',
        `/issues/${issue._id as string}/attachments/${attachmentId}/download`,
        { token: owner.token }
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.raw, 'hello attachment');
      assert.match(
        res.headers.get('content-disposition') ?? '',
        /^attachment; filename="notes.txt"/
      );
      assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff');
    });

    it('blocks downloads without access', async () => {
      const outsiderRes = await api(
        'GET',
        `/issues/${issue._id as string}/attachments/${attachmentId}/download`,
        { token: outsider.token }
      );
      assert.strictEqual(outsiderRes.status, 403);
      const anonymous = await api(
        'GET',
        `/issues/${issue._id as string}/attachments/${attachmentId}/download`
      );
      assert.strictEqual(anonymous.status, 401);
      // An attachment cannot be fetched through a different issue
      const otherIssue = await createIssue(api, owner, projectId);
      const wrongIssue = await api(
        'GET',
        `/issues/${
          otherIssue._id as string
        }/attachments/${attachmentId}/download`,
        { token: owner.token }
      );
      assert.strictEqual(wrongIssue.status, 404);
    });

    it('rejects disallowed, mismatched and forged files', async () => {
      const exe = await upload(
        member,
        'MZ...',
        'tool.exe',
        'application/octet-stream'
      );
      assert.strictEqual(exe.status, 415);
      const svg = await upload(
        member,
        '<svg onload="alert(1)"/>',
        'x.svg',
        'image/svg+xml'
      );
      assert.strictEqual(svg.status, 415);
      const mismatch = await upload(member, 'text', 'photo.png', 'text/plain');
      assert.strictEqual(mismatch.status, 415);
      const forged = await upload(
        member,
        'not really a png',
        'photo.png',
        'image/png'
      );
      assert.strictEqual(forged.status, 415);
      assert.match(forged.data.message, /does not look like a valid PNG/);
      const realPng = await upload(
        member,
        PNG_HEADER,
        'photo.png',
        'image/png'
      );
      assert.strictEqual(realPng.status, 201);
      const empty = await upload(member, '', 'empty.txt', 'text/plain');
      assert.strictEqual(empty.status, 400);
    });

    it('rejects files above the configured size limit', async () => {
      const big = Buffer.alloc(1024 * 1024 + 10, 'a');
      const res = await upload(member, big, 'big.txt', 'text/plain');
      assert.strictEqual(res.status, 413);
    });

    it('neutralises path traversal in file names', async () => {
      const res = await upload(
        member,
        'secret',
        '../../../etc/passwd.txt',
        'text/plain'
      );
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.data.fileName, 'passwd.txt');
      const files = listFiles(uploadDir);
      assert.ok(files.length >= 1);
      files.forEach((file) => {
        assert.ok(file.startsWith(path.resolve(uploadDir)));
        assert.match(path.basename(file), /^[a-f\d-]{36}\.[a-z]+$/);
      });
    });

    it('only lets the uploader or a manager remove an attachment', async () => {
      const ownerFile = await upload(
        owner,
        'owner file',
        'owner.txt',
        'text/plain'
      );
      const denied = await api(
        'DELETE',
        `/issues/${issue._id as string}/attachments/${
          ownerFile.data._id as string
        }`,
        { token: member.token }
      );
      assert.strictEqual(denied.status, 403);
      const allowed = await api(
        'DELETE',
        `/issues/${issue._id as string}/attachments/${attachmentId}`,
        { token: member.token }
      );
      assert.strictEqual(allowed.status, 200);
      const gone = await api(
        'GET',
        `/issues/${issue._id as string}/attachments/${attachmentId}/download`,
        { token: owner.token }
      );
      assert.strictEqual(gone.status, 404);
    });

    it('deletes stored files when the issue is deleted', async () => {
      const filesBefore = listFiles(uploadDir).length;
      assert.ok(filesBefore > 0);
      const res = await api(
        'DELETE',
        `/issues/${issue._id as string}?userId=${owner.user._id as string}`,
        { token: owner.token }
      );
      assert.strictEqual(res.status, 200);
      const remaining = listFiles(uploadDir).filter((file) =>
        file.includes(issue._id as string)
      );
      assert.strictEqual(remaining.length, 0);
    });
  }
);
