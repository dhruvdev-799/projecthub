import { Project } from 'types';

import { getDueDateState } from './dueDate';
import { IssueRow } from './issueSort';

export type ProjectStats = {
  projects: number;
  total: number;
  open: number;
  completed: number;
  overdue: number;
  assignedOpen: number;
};

/**
 * Real counts derived from the projects' board columns. An issue is
 * completed when it is in its project's completion column.
 */
export const getProjectStats = (
  projects: Project[],
  userId: string,
  now: Date = new Date()
): ProjectStats => {
  const stats: ProjectStats = {
    projects: projects.length,
    total: 0,
    open: 0,
    completed: 0,
    overdue: 0,
    assignedOpen: 0,
  };

  projects.forEach((project) => {
    project.columns.forEach((column) => {
      column.issues.forEach((issue) => {
        stats.total += 1;
        if (column.isDoneColumn) {
          stats.completed += 1;
          return;
        }
        stats.open += 1;
        if (getDueDateState(issue.dueDate, false, now) === 'overdue') {
          stats.overdue += 1;
        }
        if (issue.assignee === userId) {
          stats.assignedOpen += 1;
        }
      });
    });
  });

  return stats;
};

/** Issues assigned to `userId` across projects, tagged with project name. */
export const getAssignedIssues = (
  projects: Project[],
  userId: string,
  includeCompleted: boolean
): IssueRow[] =>
  projects.flatMap((project) =>
    project.columns
      .filter((column) => includeCompleted || !column.isDoneColumn)
      .flatMap((column) =>
        column.issues
          .filter((issue) => issue.assignee === userId)
          .map((issue) => ({ ...issue, projectName: project.name }))
      )
  );
