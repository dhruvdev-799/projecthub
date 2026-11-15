import { Column, Issue, Project, User } from 'types';

export const makeIssue = (
  overrides: Partial<Issue> & { _id: string }
): Issue => ({
  project: 'p1',
  type: 'task',
  priority: 'medium',
  status: 'to do',
  title: `Issue ${overrides._id}`,
  reporter: 'u1',
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  ...overrides,
});

export const members: User<string>[] = [
  {
    _id: 'u1',
    firstName: 'Zoe',
    lastName: 'Adams',
    email: 'zoe@example.com',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    completedWelcome: true,
  },
  {
    _id: 'u2',
    firstName: 'Ben',
    lastName: 'Clark',
    email: 'ben@example.com',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    completedWelcome: true,
  },
];

// Custom board order: Done is deliberately not last alphabetically
export const columns: Column[] = [
  { _id: 'c1', name: 'To Do', isDoneColumn: false, issues: [] },
  { _id: 'c2', name: 'QA', isDoneColumn: false, issues: [] },
  { _id: 'c3', name: 'Done', isDoneColumn: true, issues: [] },
];

export const makeProject = (
  issuesByColumn: Issue[][],
  overrides: Partial<Project> = {}
): Project => ({
  _id: 'p1',
  name: 'Project One',
  members,
  description: 'desc',
  category: 'software',
  columns: columns.map((column, i) => ({
    ...column,
    issues: issuesByColumn[i] ?? [],
  })),
  ...overrides,
});
