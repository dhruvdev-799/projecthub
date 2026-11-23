import 'module-alias/register';
import assert from 'node:assert';
import { describe, it } from 'node:test';

import { Types } from 'mongoose';

import { isManager, isProjectMember } from 'utils/access';
import {
  matchesSignature,
  sanitizeFilename,
  validateAttachment,
} from 'utils/attachmentValidation';
import { neutralizeFormula, parseCsv, toCsv } from 'utils/csv';
import {
  buildExportRows,
  exportFileName,
  toCsvExport,
} from 'utils/issueExport';
import {
  describeUnmapped,
  mapIssueType,
  mapPriority,
  matchAssignee,
  parseJiraDate,
  suggestMapping,
  suggestStatusMapping,
  validateRows,
} from 'utils/jiraImport';
import {
  buildMessage,
  getAssignmentRecipients,
  getCommentRecipients,
  getStatusChangeRecipients,
  uniqueRecipients,
} from 'utils/notifications';
import {
  createResetToken,
  hashResetToken,
  isTokenIssuedBeforePasswordChange,
  RESET_TOKEN_PATTERN,
  tokenMatchesHash,
} from 'utils/passwordReset';
import { RateLimiter, retryMessage } from 'utils/rateLimiter';

const id = () => new Types.ObjectId();

describe('rate limiter', () => {
  it('allows requests up to the limit, then blocks until the window resets', () => {
    let now = 0;
    const limiter = new RateLimiter({ windowMs: 1000, max: 2, now: () => now });
    assert.strictEqual(limiter.hit('a').allowed, true);
    assert.strictEqual(limiter.hit('a').allowed, true);
    const blocked = limiter.hit('a');
    assert.strictEqual(blocked.allowed, false);
    assert.strictEqual(blocked.retryAfterMs, 1000);
    // Other keys are independent
    assert.strictEqual(limiter.hit('b').allowed, true);
    now = 1000;
    assert.strictEqual(limiter.hit('a').allowed, true);
  });

  it('check() does not count an attempt and reset() clears a key', () => {
    const limiter = new RateLimiter({ windowMs: 1000, max: 1 });
    assert.strictEqual(limiter.check('x').allowed, true);
    limiter.hit('x');
    assert.strictEqual(limiter.check('x').allowed, false);
    limiter.reset('x');
    assert.strictEqual(limiter.check('x').allowed, true);
  });

  it('builds a readable retry message', () => {
    assert.strictEqual(
      retryMessage(
        { allowed: false, remaining: 0, retryAfterMs: 61000 },
        'login attempts'
      ),
      'Too many login attempts. Please wait 2 minutes and try again.'
    );
  });
});

describe('password reset tokens', () => {
  it('creates 256-bit hex tokens and stores only their SHA-256 hash', () => {
    const { token, tokenHash, expiresAt } = createResetToken(0);
    assert.match(token, RESET_TOKEN_PATTERN);
    assert.notStrictEqual(token, tokenHash);
    assert.strictEqual(hashResetToken(token), tokenHash);
    assert.strictEqual(expiresAt.getTime(), 30 * 60 * 1000);
    assert.strictEqual(tokenMatchesHash(token, tokenHash), true);
    assert.strictEqual(
      tokenMatchesHash(createResetToken().token, tokenHash),
      false
    );
  });

  it('never produces the same token twice', () => {
    const tokens = new Set(
      Array.from({ length: 50 }, () => createResetToken().token)
    );
    assert.strictEqual(tokens.size, 50);
  });

  it('rejects sessions issued before a password change', () => {
    const changedAt = new Date('2026-01-01T12:00:10.500Z');
    const before = Math.floor(
      new Date('2026-01-01T12:00:09Z').getTime() / 1000
    );
    const sameSecond = Math.floor(changedAt.getTime() / 1000);
    assert.strictEqual(
      isTokenIssuedBeforePasswordChange(before, changedAt),
      true
    );
    assert.strictEqual(
      isTokenIssuedBeforePasswordChange(sameSecond, changedAt),
      false
    );
    assert.strictEqual(
      isTokenIssuedBeforePasswordChange(before, undefined),
      false
    );
  });
});

describe('notification recipients', () => {
  const actor = id();
  const assignee = id();
  const reporter = id();

  it('never notifies the actor and removes duplicates', () => {
    assert.deepStrictEqual(
      uniqueRecipients([assignee, assignee.toString(), actor, null], actor),
      [assignee.toString()]
    );
  });

  it('notifies a new assignee only when the assignee changes', () => {
    assert.deepStrictEqual(
      getAssignmentRecipients(undefined, assignee, actor),
      [assignee.toString()]
    );
    assert.deepStrictEqual(
      getAssignmentRecipients(assignee, assignee, actor),
      []
    );
    assert.deepStrictEqual(
      getAssignmentRecipients(undefined, actor, actor),
      []
    );
    assert.deepStrictEqual(
      getAssignmentRecipients(assignee, undefined, actor),
      []
    );
  });

  it('notifies assignee and reporter about status changes', () => {
    assert.deepStrictEqual(
      getStatusChangeRecipients({ assignee, reporter }, actor).sort(),
      [assignee.toString(), reporter.toString()].sort()
    );
    assert.deepStrictEqual(
      getStatusChangeRecipients({ assignee, reporter }, reporter),
      [assignee.toString()]
    );
  });

  it('notifies everyone involved in a comment thread except the author', () => {
    const earlier = id();
    const recipients = getCommentRecipients(
      { assignee, reporter },
      [earlier, actor, reporter],
      actor
    );
    assert.deepStrictEqual(
      recipients.sort(),
      [assignee.toString(), reporter.toString(), earlier.toString()].sort()
    );
  });

  it('builds readable messages and truncates long text', () => {
    const who = { _id: actor, firstName: 'Ana', lastName: 'Lee' };
    assert.strictEqual(
      buildMessage('issue_assigned', who, 'Fix login'),
      'Ana Lee assigned you “Fix login”'
    );
    assert.strictEqual(
      buildMessage('issue_status_changed', who, 'Fix login', 'Done'),
      'Ana Lee moved “Fix login” to Done'
    );
    const long = buildMessage(
      'issue_commented',
      who,
      'x'.repeat(200),
      'y'.repeat(500)
    );
    assert.ok(long.length < 260);
    assert.ok(long.includes('…'));
  });
});

describe('permission helpers', () => {
  it('identifies managers and project members', () => {
    assert.strictEqual(isManager({ role: 'admin' }), true);
    assert.strictEqual(isManager({ role: 'project manager' }), true);
    assert.strictEqual(isManager({ role: 'member' }), false);
    assert.strictEqual(isManager({}), false);
    const member = id();
    assert.strictEqual(
      isProjectMember({ members: [member] }, member.toString()),
      true
    );
    assert.strictEqual(isProjectMember({ members: [member] }, id()), false);
  });
});

describe('attachment validation', () => {
  const PNG = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0,
  ]);
  const check = (
    originalName: string,
    mimeType: string,
    buffer: Buffer,
    maxBytes = 1000
  ) =>
    validateAttachment({
      originalName,
      mimeType,
      size: buffer.length,
      buffer,
      maxBytes,
    });

  it('accepts allowed files and returns the canonical MIME type', () => {
    const result = check(
      'Report.PDF',
      'application/pdf',
      Buffer.from('%PDF-1.7 ...')
    );
    assert.ok(result.ok);
    if (result.ok) {
      assert.strictEqual(result.extension, '.pdf');
      assert.strictEqual(result.mimeType, 'application/pdf');
    }
    assert.ok(check('shot.png', 'image/png', PNG).ok);
    assert.ok(
      check('notes.csv', 'application/vnd.ms-excel', Buffer.from('a,b')).ok
    );
  });

  it('rejects dangerous types, mismatched MIME types and forged content', () => {
    const exe = check(
      'setup.exe',
      'application/octet-stream',
      Buffer.from('MZ')
    );
    assert.strictEqual(exe.ok, false);
    assert.strictEqual(
      check('x.html', 'text/html', Buffer.from('<b>')).ok,
      false
    );
    assert.strictEqual(
      check('x.svg', 'image/svg+xml', Buffer.from('<svg/>')).ok,
      false
    );
    assert.strictEqual(check('x.png', 'text/plain', PNG).ok, false);
    assert.strictEqual(
      check('x.png', 'image/png', Buffer.from('plain text')).ok,
      false
    );
    assert.strictEqual(
      check('x.txt', 'text/plain', Buffer.from([0x00, 0x01, 0x02])).ok,
      false
    );
    assert.strictEqual(
      check(
        'x.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        Buffer.from('not zip')
      ).ok,
      false
    );
  });

  it('rejects empty and oversized files with the right status', () => {
    const empty = check('a.txt', 'text/plain', Buffer.alloc(0));
    assert.ok(!empty.ok && empty.status === 400);
    const big = check('a.txt', 'text/plain', Buffer.alloc(2000, 'a'));
    assert.ok(!big.ok && big.status === 413);
  });

  it('sanitises names and strips paths', () => {
    assert.strictEqual(sanitizeFilename('../../etc/passwd.txt'), 'passwd.txt');
    assert.strictEqual(
      sanitizeFilename('C:\\Users\\me\\evil<>.txt'),
      'evil.txt'
    );
    assert.strictEqual(sanitizeFilename('...hidden.txt'), 'hidden.txt');
    assert.strictEqual(sanitizeFilename('\u0000\u0001'), 'file');
    const long = sanitizeFilename(`${'a'.repeat(300)}.pdf`);
    assert.ok(long.length <= 120 && long.endsWith('.pdf'));
  });

  it('checks file signatures', () => {
    assert.strictEqual(matchesSignature(Buffer.from('GIF89a...'), 'gif'), true);
    assert.strictEqual(
      matchesSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'jpeg'),
      true
    );
    assert.strictEqual(
      matchesSignature(Buffer.from('RIFF\0\0\0\0WEBPVP8'), 'webp'),
      true
    );
    assert.strictEqual(
      matchesSignature(Buffer.from('PK\u0003\u0004'), 'zip'),
      true
    );
  });
});

describe('CSV', () => {
  it('parses quoted fields, escaped quotes, line breaks and a BOM', () => {
    const rows = parseCsv(
      '\uFEFFa,b,c\r\n"x, y","he said ""hi""","line1\nline2"\n\n1,2,3'
    );
    assert.deepStrictEqual(rows, [
      ['a', 'b', 'c'],
      ['x, y', 'he said "hi"', 'line1\nline2'],
      ['1', '2', '3'],
    ]);
  });

  it('keeps stray quotes inside unquoted fields and rejects unclosed quotes', () => {
    assert.deepStrictEqual(parseCsv('=HYPERLINK("x"),b'), [
      ['=HYPERLINK("x")', 'b'],
    ]);
    assert.throws(() => parseCsv('a\n"open'));
  });

  it('neutralises spreadsheet formulas when writing', () => {
    ['=1+1', '+cmd', '-2', '@SUM(A1)', '\tx'].forEach((value) => {
      assert.ok(neutralizeFormula(value).startsWith("'"));
    });
    assert.strictEqual(neutralizeFormula('Normal'), 'Normal');
    assert.strictEqual(
      toCsv([['a,b', 'say "x"', '=evil()', null]]),
      '"a,b","say ""x""",\'=evil(),'
    );
  });

  it('round-trips values through toCsv and parseCsv', () => {
    const values = [
      ['Title', 'Body'],
      ['Comma, quote "q"', 'Multi\nline'],
    ];
    assert.deepStrictEqual(parseCsv(toCsv(values)), values);
  });
});

describe('issue export formatting', () => {
  const columnA = {
    _id: id(),
    name: 'To Do',
    isDoneColumn: false,
    issues: [] as Types.ObjectId[],
  };
  const columnB = {
    _id: id(),
    name: 'Shipped',
    isDoneColumn: true,
    issues: [] as Types.ObjectId[],
  };
  const user = { _id: id(), firstName: 'Ana', lastName: 'Lee' };
  const issue = (title: string) => ({
    _id: id(),
    title,
    type: 'task',
    priority: 'high',
    reporter: user._id,
    assignee: user._id,
    createdAt: new Date('2026-01-02T03:04:05Z'),
    updatedAt: new Date('2026-01-03T03:04:05Z'),
    dueDate: new Date('2026-02-01T00:00:00Z'),
  });
  const first = issue('First');
  const second = issue('Second');
  const done = issue('=Done formula');
  columnA.issues = [second._id, first._id];
  columnB.issues = [done._id];

  const rows = buildExportRows({
    columns: [columnA, columnB],
    issues: [first, second, done],
    users: [user],
    commentCounts: new Map([[first._id.toString(), 2]]),
    attachmentCounts: new Map(),
  });

  it('keeps board order and custom column names', () => {
    assert.deepStrictEqual(
      rows.map((r) => r.title),
      ['Second', 'First', '=Done formula']
    );
    assert.deepStrictEqual(
      rows.map((r) => r.status),
      ['To Do', 'To Do', 'Shipped']
    );
    assert.deepStrictEqual(
      rows.map((r) => r.boardPosition),
      [1, 2, 1]
    );
    assert.strictEqual(rows[2].completed, true);
    assert.strictEqual(rows[1].comments, 2);
    assert.strictEqual(rows[0].assignee, 'Ana Lee');
    assert.strictEqual(rows[0].dueDate, '2026-02-01T00:00:00.000Z');
  });

  it('writes a header row and neutralised values', () => {
    const csv = toCsvExport(rows);
    const [header, , , last] = parseCsv(csv);
    assert.strictEqual(header[0], 'Issue ID');
    assert.strictEqual(last[1], "'=Done formula");
    assert.strictEqual(last[8], 'Yes');
  });

  it('creates safe file names', () => {
    const date = new Date('2026-11-23T10:00:00Z');
    assert.strictEqual(
      exportFileName('My "Project" / Ünïcode!', 'csv', date),
      'projecthub-my-project-unicode-issues-2026-11-23.csv'
    );
    assert.strictEqual(
      exportFileName('***', 'json', date),
      'projecthub-project-issues-2026-11-23.json'
    );
  });
});

describe('Jira field mapping', () => {
  const headers = [
    'Issue key',
    'Summary',
    'Issue Type',
    'Status',
    'Priority',
    'Assignee',
    'Due date',
    'Created',
    'Labels',
  ];
  const columns = [
    { _id: 'c1', name: 'Backlog', isDoneColumn: false },
    { _id: 'c2', name: 'In Progress', isDoneColumn: false },
    { _id: 'c3', name: 'Shipped', isDoneColumn: true },
  ];

  it('suggests the standard Jira columns', () => {
    const mapping = suggestMapping(headers);
    assert.strictEqual(mapping.title, 1);
    assert.strictEqual(mapping.externalKey, 0);
    assert.strictEqual(mapping.dueDate, 6);
    assert.strictEqual(mapping.description, null);
  });

  it('maps priorities and types with warnings for approximations', () => {
    assert.strictEqual(mapPriority('Highest').value, 'high');
    assert.strictEqual(mapPriority('Lowest').value, 'low');
    assert.ok(mapPriority('P0').warning);
    assert.strictEqual(mapIssueType('Sub-task').value, 'task');
    assert.strictEqual(mapIssueType('Epic').value, 'story');
    assert.ok(mapIssueType('Epic').warning);
    assert.strictEqual(mapIssueType('Bug').warning, undefined);
  });

  it('parses Jira and ISO dates and rejects invalid ones', () => {
    assert.strictEqual(parseJiraDate('15/Nov/26 3:00 PM')?.getFullYear(), 2026);
    assert.strictEqual(parseJiraDate('2026-11-15')?.getDate(), 15);
    assert.strictEqual(parseJiraDate('31/Feb/26'), null);
    assert.strictEqual(parseJiraDate('soon'), null);
    assert.strictEqual(parseJiraDate(''), null);
  });

  it('suggests columns for statuses and leaves unknown ones unmapped', () => {
    const mapping = suggestStatusMapping(
      ['To Do', 'In Progress', 'Closed', 'Blocked'],
      columns
    );
    assert.deepStrictEqual(mapping, {
      'To Do': 'c1',
      'In Progress': 'c2',
      Closed: 'c3',
      Blocked: null,
    });
  });

  it('only matches assignees that are real project members', () => {
    const members = [{ _id: 'u1', firstName: 'Ana', lastName: 'Lee' }];
    assert.strictEqual(matchAssignee('ana lee', members)?._id, 'u1');
    assert.strictEqual(matchAssignee('Someone Else', members), null);
  });

  it('validates rows: required title, statuses, duplicates and existing keys', () => {
    const rows = [
      [
        'P-1',
        'Good',
        'Bug',
        'To Do',
        'High',
        'Ana Lee',
        '2026-12-01',
        '2026-01-01',
        'ui',
      ],
      ['P-2', '', 'Task', 'To Do', 'Low', '', '', '', ''],
      ['P-1', 'Dup', 'Task', 'To Do', 'Low', '', '', '', ''],
      ['P-4', 'Odd status', 'Task', 'Blocked', 'Low', 'Nobody', 'bad', '', ''],
      ['p-9', 'Already', 'Task', 'To Do', 'Low', '', '', '', ''],
    ];
    const result = validateRows({
      headers,
      rows,
      mapping: suggestMapping(headers),
      statusMapping: { 'To Do': 'c1', Blocked: null },
      columns,
      members: [{ _id: 'u1', firstName: 'Ana', lastName: 'Lee' }],
      existingKeys: new Set(['p-9']),
      options: { appendUnmappedToDescription: true },
    });
    assert.deepStrictEqual(result[0].errors, []);
    assert.strictEqual(result[0].data.assigneeId, 'u1');
    assert.strictEqual(result[0].data.columnId, 'c1');
    assert.match(result[0].data.description, /Labels: ui/);
    assert.deepStrictEqual(result[1].errors, ['Title (Summary) is empty']);
    assert.match(result[2].errors[0], /Duplicate of row 2/);
    assert.match(result[3].errors[0], /not mapped/);
    assert.match(result[3].warnings.join(' '), /Nobody.*unassigned/);
    assert.match(result[3].warnings.join(' '), /Due date "bad"/);
    assert.match(result[4].errors[0], /already been imported/);
  });

  it('explains columns that have no ProjectHub field', () => {
    const unmapped = describeUnmapped(headers, suggestMapping(headers), {
      appendUnmappedToDescription: false,
    });
    assert.deepStrictEqual(
      unmapped.map((u) => u.name),
      ['Labels']
    );
    assert.match(unmapped[0].reason, /not imported/);
  });
});
