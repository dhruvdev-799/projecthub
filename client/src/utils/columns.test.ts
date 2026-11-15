import { Column, Issue } from 'types';

import {
  getAllIssues,
  getApiErrorMessage,
  getColumnColors,
  getIssueCounts,
  moveIssue,
  moveItem,
  normalizeColumnName,
  reorderColumnsById,
  validateColumnName,
} from './columns';

const issue = (id: string, status: string): Issue => ({
  _id: id,
  project: 'p1',
  type: 'task',
  priority: 'low',
  status,
  title: `Issue ${id}`,
  reporter: 'u1',
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
});

const makeColumns = (): Column[] => [
  { _id: 'c1', name: 'To Do', isDoneColumn: false, issues: [issue('a', 'to do'), issue('b', 'to do')] },
  { _id: 'c2', name: 'In Progress', isDoneColumn: false, issues: [issue('c', 'in progress')] },
  { _id: 'c3', name: 'Done', isDoneColumn: true, issues: [issue('d', 'done')] },
];

describe('normalizeColumnName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeColumnName('  QA    Review ')).toBe('QA Review');
  });
});

describe('validateColumnName', () => {
  const columns = makeColumns();

  it('rejects blank names', () => {
    expect(validateColumnName('   ', columns)).toBe('Column name is required');
  });

  it('rejects names longer than 30 characters', () => {
    expect(validateColumnName('x'.repeat(31), columns)).toMatch(/30 characters/);
    expect(validateColumnName('x'.repeat(30), columns)).toBeNull();
  });

  it('rejects duplicates case-insensitively', () => {
    expect(validateColumnName('to do', columns)).toMatch(/already exists/);
    expect(validateColumnName('  DONE ', columns)).toMatch(/already exists/);
  });

  it('allows a column to keep or re-case its own name when renaming', () => {
    expect(validateColumnName('to do', columns, 'c1')).toBeNull();
    expect(validateColumnName('Done', columns, 'c1')).toMatch(/already exists/);
  });

  it('accepts a valid new name', () => {
    expect(validateColumnName('QA', columns)).toBeNull();
  });
});

describe('moveItem / reorderColumnsById', () => {
  it('moves an element to a new index without mutating', () => {
    const input = ['a', 'b', 'c', 'd'];
    expect(moveItem(input, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(input, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(input).toEqual(['a', 'b', 'c', 'd']);
  });

  it('reorders columns by id and keeps their issues untouched', () => {
    const columns = makeColumns();
    const reordered = reorderColumnsById(columns, ['c3', 'c1', 'c2']);
    expect(reordered.map((col) => col._id)).toEqual(['c3', 'c1', 'c2']);
    expect(reordered[1].issues).toBe(columns[0].issues);
  });
});

describe('moveIssue', () => {
  it('moves an issue between columns and updates its status', () => {
    const columns = makeColumns();
    const result = moveIssue(columns, 'c1', 0, 'c3', 1);
    expect(result[0].issues.map((i) => i._id)).toEqual(['b']);
    expect(result[2].issues.map((i) => i._id)).toEqual(['d', 'a']);
    expect(result[2].issues[1].status).toBe('done');
    // Input is not mutated
    expect(columns[0].issues.map((i) => i._id)).toEqual(['a', 'b']);
  });

  it('reorders within a column', () => {
    const result = moveIssue(makeColumns(), 'c1', 0, 'c1', 1);
    expect(result[0].issues.map((i) => i._id)).toEqual(['b', 'a']);
  });

  it('ignores unknown columns or indexes', () => {
    const columns = makeColumns();
    expect(moveIssue(columns, 'nope', 0, 'c1', 0)).toBe(columns);
    expect(moveIssue(columns, 'c1', 9, 'c2', 0)).toBe(columns);
  });
});

describe('counts and colours', () => {
  it('counts all issues and completed issues from the done column', () => {
    const project = { columns: makeColumns() };
    expect(getAllIssues(project).map((i) => i._id)).toEqual(['a', 'b', 'c', 'd']);
    expect(getIssueCounts(project)).toEqual({ total: 4, completed: 1 });
  });

  it('keeps the original palette for four columns and extends it for more', () => {
    expect(getColumnColors(4)).toEqual(['#D0BFFF', '#9775FA', '#7048E8', '#5F3DC4']);
    expect(getColumnColors(12)).toHaveLength(12);
  });
});

describe('getApiErrorMessage', () => {
  it('prefers the server message, then zod issues, then the fallback', () => {
    expect(getApiErrorMessage({ response: { data: { message: 'Taken' } } }, 'x')).toBe('Taken');
    expect(getApiErrorMessage({ response: { data: { issues: [{ message: 'Too long' }] } } }, 'x')).toBe('Too long');
    expect(getApiErrorMessage(new Error('network'), 'Fallback')).toBe('Fallback');
  });
});
