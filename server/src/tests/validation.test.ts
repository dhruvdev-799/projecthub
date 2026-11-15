import 'module-alias/register';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createIssueSchema,
  reorderColumnsSchema,
  updateIssueSchema,
} from 'lib/zod';
import {
  buildColumns,
  columnNameRegex,
  normalizeColumnName,
  toIssueStatus,
} from 'utils/columns';
import { isValidDueDate, toDueDate } from 'utils/dueDate';

const id = (n: number) => n.toString(16).padStart(24, '0');

const validCreate = {
  project: id(1),
  title: 'Write report',
  type: 'task',
  priority: 'high',
  status: 'to do',
  reporter: id(2),
};

const validUpdate = {
  title: 'Write report',
  type: 'bug',
  priority: 'low',
  status: 'in progress',
  reporter: id(2),
  updatedFields: ['dueDate'],
  userId: id(2),
};

describe('isValidDueDate', () => {
  it('accepts ISO dates and date-only strings in range', () => {
    assert.equal(isValidDueDate('2026-11-20T00:00:00.000Z'), true);
    assert.equal(isValidDueDate('2026-11-20'), true);
    assert.equal(isValidDueDate('2000-01-01T00:00:00.000Z'), true);
    assert.equal(isValidDueDate('2100-12-31T23:59:59.999Z'), true);
  });

  it('rejects unparseable, blank and out-of-range dates', () => {
    assert.equal(isValidDueDate('not a date'), false);
    assert.equal(isValidDueDate(''), false);
    assert.equal(isValidDueDate('   '), false);
    assert.equal(isValidDueDate('1999-12-31T23:59:59.999Z'), false);
    assert.equal(isValidDueDate('2101-01-01T00:00:00.000Z'), false);
  });
});

describe('toDueDate', () => {
  it('converts to a Date, or undefined for no due date', () => {
    assert.ok(toDueDate('2026-11-20') instanceof Date);
    assert.equal(toDueDate(null), undefined);
    assert.equal(toDueDate(undefined), undefined);
  });
});

describe('createIssueSchema', () => {
  it('accepts an issue without a due date (backwards compatible)', () => {
    assert.equal(createIssueSchema.safeParse(validCreate).success, true);
  });

  it('accepts a valid or null due date', () => {
    const iso = { ...validCreate, dueDate: '2026-12-01T00:00:00.000Z' };
    assert.equal(createIssueSchema.safeParse(iso).success, true);
    const empty = { ...validCreate, dueDate: null };
    assert.equal(createIssueSchema.safeParse(empty).success, true);
  });

  it('rejects an invalid due date with a clear message', () => {
    const result = createIssueSchema.safeParse({
      ...validCreate,
      dueDate: '31/31/2026',
    });
    assert.equal(result.success, false);
    if (!result.success) {
      assert.match(result.error.issues[0].message, /Due date/);
      assert.deepEqual(result.error.issues[0].path, ['dueDate']);
    }
  });

  it('rejects a non-string due date', () => {
    const result = createIssueSchema.safeParse({ ...validCreate, dueDate: 5 });
    assert.equal(result.success, false);
  });

  it('requires a title, valid enums and ids', () => {
    assert.equal(
      createIssueSchema.safeParse({ ...validCreate, title: '  ' }).success,
      false
    );
    assert.equal(
      createIssueSchema.safeParse({ ...validCreate, priority: 'urgent' })
        .success,
      false
    );
    assert.equal(
      createIssueSchema.safeParse({ ...validCreate, project: 'abc' }).success,
      false
    );
  });

  it('requires a status or column id', () => {
    const { status, ...withoutStatus } = validCreate;
    assert.equal(status, 'to do');
    assert.equal(createIssueSchema.safeParse(withoutStatus).success, false);
    assert.equal(
      createIssueSchema.safeParse({ ...withoutStatus, columnId: id(3) })
        .success,
      true
    );
  });
});

describe('updateIssueSchema', () => {
  it('accepts setting, clearing and omitting the due date', () => {
    assert.equal(
      updateIssueSchema.safeParse({ ...validUpdate, dueDate: '2027-01-15' })
        .success,
      true
    );
    assert.equal(
      updateIssueSchema.safeParse({ ...validUpdate, dueDate: null }).success,
      true
    );
    assert.equal(updateIssueSchema.safeParse(validUpdate).success, true);
  });

  it('rejects invalid due dates', () => {
    assert.equal(
      updateIssueSchema.safeParse({ ...validUpdate, dueDate: 'tomorrow' })
        .success,
      false
    );
    assert.equal(
      updateIssueSchema.safeParse({ ...validUpdate, dueDate: '3024-01-01' })
        .success,
      false
    );
  });
});

describe('column helpers', () => {
  it('normalises names and derives issue statuses', () => {
    assert.equal(normalizeColumnName('  QA    Review '), 'QA Review');
    assert.equal(toIssueStatus('QA Review'), 'qa review');
  });

  it('matches names case-insensitively and escapes regex characters', () => {
    assert.equal(columnNameRegex('Done').test('done'), true);
    assert.equal(columnNameRegex('A.*').test('AB'), false);
    assert.equal(columnNameRegex('A.*').test('a.*'), true);
  });

  it('builds the default columns from legacy arrays', () => {
    const columns = buildColumns({ todoIssues: [] });
    assert.deepEqual(
      columns.map((column) => column.name),
      ['To Do', 'In Progress', 'In Review', 'Done']
    );
    assert.deepEqual(
      columns.map((column) => column.isDoneColumn),
      [false, false, false, true]
    );
  });

  it('rejects duplicate ids when reordering', () => {
    assert.equal(
      reorderColumnsSchema.safeParse({ columnIds: [id(1), id(1)] }).success,
      false
    );
    assert.equal(
      reorderColumnsSchema.safeParse({ columnIds: [id(1), id(2)] }).success,
      true
    );
  });
});
