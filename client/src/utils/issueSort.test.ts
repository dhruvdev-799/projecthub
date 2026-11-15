import { columns, makeIssue, members } from 'test-utils/issues';

import {
  createIssueSortAccessors,
  getStatusRank,
  matchesTitle,
} from './issueSort';
import { sortItems } from './sortItems';

const accessors = createIssueSortAccessors({ p1: columns }, members);
const ids = (items: { _id: string }[]) => items.map((item) => item._id);

const issues = [
  makeIssue({
    _id: 'a',
    priority: 'medium',
    status: 'done',
    dueDate: '2026-03-01T00:00:00.000Z',
    createdAt: '2026-01-05T00:00:00.000Z',
    assignee: 'u1',
  }),
  makeIssue({
    _id: 'b',
    priority: 'high',
    status: 'to do',
    createdAt: '2026-01-01T00:00:00.000Z',
  }),
  makeIssue({
    _id: 'c',
    priority: 'low',
    status: 'qa',
    dueDate: '2026-02-01T00:00:00.000Z',
    createdAt: '2026-01-09T00:00:00.000Z',
    assignee: 'u2',
  }),
  makeIssue({
    _id: 'd',
    priority: 'high',
    status: 'qa',
    dueDate: '2026-02-15T00:00:00.000Z',
    createdAt: '2026-01-03T00:00:00.000Z',
  }),
];

describe('issue sorting', () => {
  it('ranks priority by the enum order (low < medium < high)', () => {
    expect(ids(sortItems(issues, accessors.priority, 'asc'))).toEqual([
      'c',
      'a',
      'b',
      'd',
    ]);
    expect(ids(sortItems(issues, accessors.priority, 'desc'))).toEqual([
      'b',
      'd',
      'a',
      'c',
    ]);
  });

  it('sorts due dates chronologically with missing due dates last in both directions', () => {
    expect(ids(sortItems(issues, accessors.dueDate, 'asc'))).toEqual([
      'c',
      'd',
      'a',
      'b',
    ]);
    expect(ids(sortItems(issues, accessors.dueDate, 'desc'))).toEqual([
      'a',
      'd',
      'c',
      'b',
    ]);
  });

  it('keeps due date and created date independent', () => {
    expect(ids(sortItems(issues, accessors.createdAt, 'asc'))).toEqual([
      'b',
      'd',
      'a',
      'c',
    ]);
    expect(ids(sortItems(issues, accessors.dueDate, 'asc'))).not.toEqual(
      ids(sortItems(issues, accessors.createdAt, 'asc'))
    );
  });

  it('orders status by the configured board columns, not alphabetically', () => {
    expect(ids(sortItems(issues, accessors.status, 'asc'))).toEqual([
      'b',
      'c',
      'd',
      'a',
    ]);
    expect(ids(sortItems(issues, accessors.status, 'desc'))).toEqual([
      'a',
      'c',
      'd',
      'b',
    ]);
  });

  it('puts unknown statuses last', () => {
    expect(
      getStatusRank(makeIssue({ _id: 'x', status: 'archived' }), {
        p1: columns,
      })
    ).toBeUndefined();
    expect(
      getStatusRank(makeIssue({ _id: 'y', project: 'other' }), { p1: columns })
    ).toBeUndefined();
  });

  it('sorts by assignee name with unassigned issues last', () => {
    expect(ids(sortItems(issues, accessors.assignee, 'asc'))).toEqual([
      'c',
      'a',
      'b',
      'd',
    ]);
    expect(ids(sortItems(issues, accessors.assignee, 'desc'))).toEqual([
      'a',
      'c',
      'b',
      'd',
    ]);
  });

  it('sorts titles case-insensitively', () => {
    const titled = [
      makeIssue({ _id: '1', title: 'beta' }),
      makeIssue({ _id: '2', title: 'Alpha' }),
    ];
    expect(ids(sortItems(titled, accessors.title, 'asc'))).toEqual(['2', '1']);
  });

  it('never mutates the original (stored) issue order', () => {
    const before = ids(issues);
    sortItems(issues, accessors.dueDate, 'desc');
    expect(ids(issues)).toEqual(before);
  });
});

describe('matchesTitle', () => {
  it('matches case-insensitively and treats a blank query as a match', () => {
    const issue = makeIssue({ _id: 'z', title: 'Fix Login Bug' });
    expect(matchesTitle(issue, 'login')).toBe(true);
    expect(matchesTitle(issue, '  ')).toBe(true);
    expect(matchesTitle(issue, 'signup')).toBe(false);
  });
});
