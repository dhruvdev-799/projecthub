import 'module-alias/register';
import assert from 'node:assert';
import { after, before, describe, it } from 'node:test';

import { parseCsv } from 'utils/csv';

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

// Shaped like a Jira "Export CSV (all fields)" file, including a repeated
// "Labels" column, quoted multi-line values and Jira's date format.
const JIRA_CSV = [
  'Summary,Issue key,Issue id,Issue Type,Status,Priority,Assignee,Reporter,Created,Due Date,Description,Labels,Labels',
  'Login fails on Safari,PROJ-1,10001,Bug,To Do,Highest,Member User,Someone,15/Oct/26 3:00 PM,20/Dec/26,"Steps:\n1. Open ""login""\n2. Fails, sometimes",frontend,safari',
  'Write onboarding docs,PROJ-2,10002,Story,In Progress,Low,Ghost Person,Someone,2026-10-01,,,docs,',
  ',PROJ-3,10003,Task,To Do,Medium,,,,,,,',
  'Duplicate key row,PROJ-1,10004,Task,To Do,Medium,,,,,,,',
  'Plan the epic,PROJ-5,10005,Epic,Waiting for Vendor,Blocker,,,,not a date,,,',
  '=HYPERLINK("http://evil.test"),PROJ-6,10006,Task,Done,Lowest,,,,,,,',
].join('\n');

describe(
  'issue export and Jira import',
  { skip: !hasTestDatabase() && 'TEST_MONGO_URI not set' },
  () => {
    let ctx: TestContext;
    let api: ReturnType<typeof createClient>;
    let owner: TestUser;
    let member: TestUser;
    let outsider: TestUser;
    let project: Json;
    let projectId: string;

    before(async () => {
      ctx = await startTestApp('importexport');
      api = createClient(ctx.baseUrl);
      owner = await registerUser(api, 'Owner');
      member = await registerUser(api, 'Member');
      outsider = await registerUser(api, 'Outsider');
      ({ project, projectId } = await createProjectWithMembers(api, owner, [
        { user: member, role: 'member' },
      ]));
    });

    after(async () => {
      await ctx?.close();
    });

    const importRequest = (
      user: TestUser,
      fields: Record<string, string>,
      csv = JIRA_CSV,
      name = 'jira.csv'
    ) =>
      api('POST', `/projects/${projectId}/import/jira`, {
        token: user.token,
        form: fileForm('file', csv, name, 'text/csv', fields),
      });

    describe('Jira import', () => {
      it('only lets project managers and admins import', async () => {
        const res = await importRequest(member, {});
        assert.strictEqual(res.status, 403);
        const outsiderRes = await importRequest(outsider, {});
        assert.strictEqual(outsiderRes.status, 403);
      });

      it('rejects non-CSV and malformed files', async () => {
        const wrongType = await importRequest(owner, {}, 'a,b', 'jira.xlsx');
        assert.strictEqual(wrongType.status, 415);
        const malformed = await importRequest(
          owner,
          {},
          'Summary\n"unterminated'
        );
        assert.strictEqual(malformed.status, 400);
        const headerOnly = await importRequest(owner, {}, 'Summary,Status');
        assert.strictEqual(headerOnly.status, 400);
      });

      it('previews with suggested mapping, status suggestions and row validation', async () => {
        const res = await importRequest(owner, {});
        assert.strictEqual(res.status, 200, res.raw);
        const { mapping, statuses, rows, summary, unsupported } = res.data;
        assert.strictEqual(mapping.title, 0);
        assert.strictEqual(mapping.externalKey, 1);
        assert.strictEqual(mapping.status, 4);
        assert.strictEqual(mapping.dueDate, 9);

        const columns = project.columns as Json[];
        const statusFor = (value: string) =>
          statuses.find((s: Json) => s.value === value)?.columnId;
        assert.strictEqual(statusFor('To Do'), columns[0]._id);
        assert.strictEqual(statusFor('In Progress'), columns[1]._id);
        assert.strictEqual(
          statusFor('Done'),
          columns.find((c) => c.isDoneColumn)?._id
        );
        assert.strictEqual(statusFor('Waiting for Vendor'), null);

        assert.strictEqual(summary.total, 6);
        assert.deepStrictEqual(rows[2].errors, ['Title (Summary) is empty']);
        assert.match(rows[3].errors[0], /Duplicate of row 2/);
        assert.match(rows[4].errors[0], /not mapped to a board column/);
        assert.match(
          rows[1].warnings.join(' '),
          /Ghost Person.*left unassigned/
        );
        assert.strictEqual(rows[0].data.assigneeName, 'Member User');
        assert.match(rows[4].warnings.join(' '), /Epic.*Story/);
        assert.match(rows[4].warnings.join(' '), /Due date "not a date"/);
        assert.ok(unsupported.some((u: Json) => u.name === 'Reporter'));
        assert.ok(unsupported.some((u: Json) => u.name === 'Labels'));
      });

      it('imports only valid rows into the mapped columns', async () => {
        const doneColumn = (project.columns as Json[]).find(
          (c) => c.isDoneColumn
        );
        const res = await importRequest(owner, {
          dryRun: 'false',
          statusMapping: JSON.stringify({
            'Waiting for Vendor': doneColumn?._id,
          }),
          options: JSON.stringify({ appendUnmappedToDescription: true }),
        });
        assert.strictEqual(res.status, 201, res.raw);
        assert.strictEqual(res.data.summary.imported, 4);
        assert.strictEqual(res.data.summary.rejected, 2);
        assert.deepStrictEqual(
          res.data.rejected.map((r: Json) => r.rowNumber),
          [4, 5]
        );

        const board = await api(
          'GET',
          `/projects/${projectId}?userId=${owner.user._id as string}`,
          { token: owner.token }
        );
        const issues = (board.data.columns as Json[]).flatMap((column) =>
          (column.issues as Json[]).map(
            (issue): Json => ({ ...issue, column: column.name })
          )
        );
        const login = issues.find((i) => i.title === 'Login fails on Safari');
        assert.ok(login);
        assert.strictEqual(login.column, 'To Do');
        assert.strictEqual(login.type, 'bug');
        assert.strictEqual(login.priority, 'high');
        assert.strictEqual(login.assignee, member.user._id);
        assert.strictEqual(new Date(login.createdAt).getFullYear(), 2026);
        assert.strictEqual(new Date(login.createdAt).getMonth(), 9);
        assert.ok(login.dueDate);
        assert.match(login.description, /--- Imported from Jira ---/);
        assert.match(login.description, /Labels: frontend/);

        const docs = issues.find((i) => i.title === 'Write onboarding docs');
        assert.strictEqual(docs?.assignee, undefined);
        assert.strictEqual(docs?.column, 'In Progress');

        const epic = issues.find((i) => i.title === 'Plan the epic');
        assert.strictEqual(epic?.column, 'Done');
        assert.ok(epic?.completedAt);
        assert.strictEqual(epic?.dueDate, undefined);
      });

      it('rejects rows that were already imported', async () => {
        const res = await importRequest(owner, {});
        assert.strictEqual(res.status, 200);
        assert.match(
          res.data.rows[0].errors.join(' '),
          /already been imported/
        );
        const commit = await importRequest(owner, { dryRun: 'false' });
        // Every remaining row is invalid (already imported, empty or unmapped)
        assert.strictEqual(commit.status, 400);
      });

      it('rejects mappings that point at missing columns', async () => {
        const res = await importRequest(owner, {
          mapping: JSON.stringify({ title: 99 }),
        });
        assert.strictEqual(res.status, 400);
      });
    });

    describe('export', () => {
      it('blocks users outside the project', async () => {
        const res = await api(
          'GET',
          `/projects/${projectId}/export?format=csv`,
          {
            token: outsider.token,
          }
        );
        assert.strictEqual(res.status, 403);
      });

      it('exports CSV with safe values for any project member', async () => {
        await createIssue(api, owner, projectId, {
          title: 'Comma, "quotes" and\nnew line',
          dueDate: '2030-01-15T00:00:00.000Z',
        });
        const res = await api(
          'GET',
          `/projects/${projectId}/export?format=csv`,
          {
            token: member.token,
          }
        );
        assert.strictEqual(res.status, 200);
        assert.match(
          res.headers.get('content-disposition') ?? '',
          /attachment; filename="projecthub-test-project-issues-\d{4}-\d{2}-\d{2}\.csv"/
        );
        const table = parseCsv(res.raw);
        const [header, ...rows] = table;
        assert.deepStrictEqual(header.slice(0, 6), [
          'Issue ID',
          'Title',
          'Description',
          'Type',
          'Priority',
          'Status',
        ]);
        assert.strictEqual(rows.length, 5);
        assert.strictEqual(res.headers.get('x-issue-count'), '5');
        const formula = rows.find((row) => row[1].includes('HYPERLINK'));
        assert.ok(formula?.[1].startsWith("'="), 'formula must be neutralised');
        const tricky = rows.find((row) => row[1].startsWith('Comma'));
        assert.strictEqual(tricky?.[1], 'Comma, "quotes" and\nnew line');
        assert.strictEqual(tricky?.[11], '2030-01-15T00:00:00.000Z');
        // Exported in board order: To Do issues first
        assert.strictEqual(rows[0][5], 'To Do');
      });

      it('exports JSON with columns and issues', async () => {
        const res = await api(
          'GET',
          `/projects/${projectId}/export?format=json`,
          {
            token: member.token,
          }
        );
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.data.project.name, 'Test Project');
        assert.deepStrictEqual(
          res.data.project.columns.map((c: Json) => c.name),
          ['To Do', 'In Progress', 'In Review', 'Done']
        );
        assert.strictEqual(res.data.issues.length, 5);
        const imported = res.data.issues.find(
          (i: Json) => i.externalKey === 'PROJ-1'
        );
        assert.strictEqual(imported.assignee, 'Member User');
        assert.strictEqual(imported.status, 'To Do');
      });

      it('rejects unknown formats', async () => {
        const res = await api(
          'GET',
          `/projects/${projectId}/export?format=xml`,
          {
            token: member.token,
          }
        );
        assert.strictEqual(res.status, 400);
      });
    });
  }
);
