export type PopulatedOrganization = {
  _id: string;
  name: string;
  members: string[];
  projects: string[];
  createdAt: string;
  updatedAt: string;
};

export type User<T = PopulatedOrganization> = {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  role?: 'admin' | 'project manager' | 'member';
  position?: string;
  org?: T;
  createdAt: string;
  updatedAt: string;
  completedWelcome: boolean;
  isDemo?: boolean;
};

export type Issue = {
  _id: string;
  project: string;
  type: 'task' | 'story' | 'bug';
  priority: 'low' | 'medium' | 'high';
  // Lowercased name of the board column the issue belongs to
  status: string;
  title: string;
  description?: string;
  reporter: string;
  assignee?: string;
  dueDate?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type Column<T = Issue> = {
  _id: string;
  name: string;
  issues: T[];
  // Issues in this column count as completed
  isDoneColumn: boolean;
};

export type Project<T = Issue, U = User<string>> = {
  _id: string;
  name: string;
  members: U[];
  description: string;
  category: 'business' | 'marketing' | 'software';
  // Board columns in display order
  columns: Column<T>[];
};

export type ProjectHistory = {
  _id: string;
  issueId: string;
  issueTitle: string;
  user: string;
  mutation: 'create' | 'update' | 'delete';
  updatedFields: string[];
  date: string;
  isDeleted: boolean;
};

export type Organization = {
  _id: string;
  name: string;
  members: User<string>[];
  projects: string[];
  createdAt: string;
  updatedAt: string;
};
