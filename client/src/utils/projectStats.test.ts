import { makeIssue, makeProject } from 'test-utils/issues';

import { getAssignedIssues, getProjectStats } from './projectStats';

const now = new Date(2026, 10, 15);

const project = makeProject([
  [
    makeIssue({
      _id: 'a',
      assignee: 'u1',
      dueDate: new Date(2026, 10, 1).toISOString(),
    }),
    makeIssue({ _id: 'b' }),
  ],
  [
    makeIssue({
      _id: 'c',
      assignee: 'u1',
      dueDate: new Date(2026, 11, 1).toISOString(),
    }),
  ],
  [
    makeIssue({
      _id: 'd',
      assignee: 'u1',
      dueDate: new Date(2026, 0, 1).toISOString(),
    }),
  ],
]);

describe('getProjectStats', () => {
  it('counts open, completed, overdue and assigned issues from real data', () => {
    expect(getProjectStats([project], 'u1', now)).toEqual({
      projects: 1,
      total: 4,
      open: 3,
      completed: 1,
      // "d" is past due but completed, so it is not overdue
      overdue: 1,
      assignedOpen: 2,
    });
  });

  it('handles no projects', () => {
    expect(getProjectStats([], 'u1', now)).toEqual({
      projects: 0,
      total: 0,
      open: 0,
      completed: 0,
      overdue: 0,
      assignedOpen: 0,
    });
  });
});

describe('getAssignedIssues', () => {
  it('returns the user’s issues tagged with the project name', () => {
    const open = getAssignedIssues([project], 'u1', false);
    expect(open.map((i) => i._id)).toEqual(['a', 'c']);
    expect(open[0].projectName).toBe('Project One');
    expect(getAssignedIssues([project], 'u1', true).map((i) => i._id)).toEqual([
      'a',
      'c',
      'd',
    ]);
  });
});
