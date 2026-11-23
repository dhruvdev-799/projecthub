import { Request, Response } from 'express';
import { ParamsDictionary } from 'express-serve-static-core';
import mongoose, { Types } from 'mongoose';

import Issue, { IIssue } from 'models/issues';
import Organization from 'models/organizations';
import ProjectHistory, { History } from 'models/projectHistory';
import Project, { IColumn, IProject } from 'models/projects';
import {
  getIssueForMember,
  getProjectForMember,
  getRequestUser,
  isProjectMember,
} from 'utils/access';
import { ensureColumns, isValidObjectId, toIssueStatus } from 'utils/columns';
import { toDueDate } from 'utils/dueDate';
import { HttpError } from 'utils/httpError';
import { removeIssueRelatedData } from 'utils/issueCleanup';
import {
  notifyIssueAssigned,
  notifyIssueStatusChanged,
} from 'utils/notifications';

const sendError = (res: Response, err: unknown) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message });
  }
  return res.status(400).json(err);
};

type CreateIssueReqBody = {
  project: string;
  title: string;
  type: 'task' | 'story' | 'bug';
  priority: 'low' | 'medium' | 'high';
  // Name of the board column (case-insensitive)
  status: string;
  // Optional: target column by ID (takes precedence over status)
  columnId?: string;
  reporter: string;
  assignee?: string | null;
  description?: string;
  dueDate?: string | null;
  isDemo?: boolean;
};

type ColumnLike = Pick<IColumn, '_id' | 'name' | 'issues' | 'isDoneColumn'>;

const findColumnByStatus = (columns: ColumnLike[], status: unknown) => {
  if (typeof status !== 'string') return undefined;
  const normalized = status.trim().toLowerCase();
  return columns.find((col) => toIssueStatus(col.name) === normalized);
};

const findColumnOfIssue = (columns: ColumnLike[], issueId: Types.ObjectId) =>
  columns.find((col) => col.issues.some((id) => id.equals(issueId)));

const getProjectColumns = async (projectId: string | Types.ObjectId) => {
  await ensureColumns([projectId]);
  const project = await Project.findById(projectId).select('columns').lean();
  return project ? project.columns : null;
};

const createIssue = async (
  req: Request<ParamsDictionary, any, CreateIssueReqBody>,
  res: Response
) => {
  const { columnId, ...issueData } = req.body;

  if (!isValidObjectId(issueData.project)) {
    return res.status(400).json({ message: 'Invalid project ID' });
  }

  try {
    const user = getRequestUser(req);
    const project = await getProjectForMember(issueData.project, user);
    if (issueData.assignee && !isProjectMember(project, issueData.assignee)) {
      return res
        .status(400)
        .json({ message: 'The assignee must be a member of this project' });
    }

    const columns = await getProjectColumns(issueData.project);
    if (!columns) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const column = columnId
      ? columns.find((col) => col._id.equals(columnId))
      : findColumnByStatus(columns, issueData.status);
    if (!column) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const newIssue = new Issue({
      ...issueData,
      assignee: issueData.assignee || undefined,
      dueDate: toDueDate(issueData.dueDate),
      status: toIssueStatus(column.name),
      completedAt: column.isDoneColumn ? new Date() : undefined,
      expireAt: issueData.isDemo
        ? new Date(Date.now() + 1000 * 60 * 60 * 12.5)
        : undefined,
    });
    const savedIssue = await newIssue.save();

    await Project.updateOne(
      { _id: issueData.project },
      { $push: { 'columns.$[col].issues': savedIssue._id } },
      { arrayFilters: [{ 'col._id': column._id }] }
    );

    const projectHistory = await ProjectHistory.findOne({
      projectId: issueData.project,
    });
    const history: History = {
      issueId: savedIssue._id,
      issueTitle: savedIssue.title,
      user: savedIssue.reporter,
      mutation: 'create',
      date: new Date(),
      isDeleted: false,
    };
    if (projectHistory) {
      projectHistory.history = [history, ...projectHistory.history];
      await projectHistory.save();
    }

    if (savedIssue.assignee) {
      await notifyIssueAssigned({
        issue: savedIssue,
        previousAssignee: undefined,
        actor: user,
      });
    }

    return res.json(savedIssue);
  } catch (err) {
    return sendError(res, err);
  }
};

const getIssueById = async (req: Request, res: Response) => {
  try {
    const { projectId } = req.query;
    if (!projectId || typeof projectId !== 'string') {
      return res.status(400).json({ message: 'Missing projectId' });
    }

    const { issue } = await getIssueForMember(
      req.params.issueId,
      getRequestUser(req)
    );
    if (!issue.project.equals(projectId)) {
      return res.status(404).json({ message: 'Issue not found' });
    }
    return res.json(issue);
  } catch (err) {
    return sendError(res, err);
  }
};

const deleteIssue = async (req: Request, res: Response) => {
  try {
    const { userId } = req.query;
    if (!userId || typeof userId !== 'string') {
      return res.status(400).json({ message: 'Missing userId' });
    }

    // Checks the user belongs to the issue's project before deleting
    await getIssueForMember(req.params.issueId, getRequestUser(req));

    const issue = await Issue.findByIdAndDelete(req.params.issueId);
    if (!issue) {
      return res.status(404).json({ message: 'Issue not found' });
    }
    await removeIssueRelatedData([issue._id]);

    await Project.findOneAndUpdate(
      { _id: issue.project },
      {
        $pull: {
          'columns.$[].issues': issue._id,
          // Legacy arrays are also cleaned so no stale reference remains
          todoIssues: issue._id,
          inProgressIssues: issue._id,
          inReviewIssues: issue._id,
          completedIssues: issue._id,
        },
      }
    );

    const projectHistory = await ProjectHistory.findOne({
      projectId: issue.project,
    });
    const history: History = {
      issueId: issue._id,
      issueTitle: issue.title,
      user: new mongoose.Types.ObjectId(userId),
      mutation: 'delete',
      date: new Date(),
      isDeleted: true,
    };
    if (projectHistory) {
      projectHistory.history = [history, ...projectHistory.history].map(
        (item) => {
          if (item.issueId.equals(issue._id)) {
            return {
              ...item,
              isDeleted: true,
            };
          }
          return item;
        }
      );
      await projectHistory.save();
    }

    return res.json(issue);
  } catch (err) {
    return sendError(res, err);
  }
};

type UpdateIssueReqBody = {
  type: 'task' | 'story' | 'bug';
  priority: 'low' | 'medium' | 'high';
  // Name of the destination board column (case-insensitive)
  status: string;
  title: string;
  description: string | null | undefined;
  reporter: string;
  assignee: string | null | undefined;
  dueDate: string | null | undefined;
  updatedFields: string[];
  userId: string;
};

const updateIssue = async (
  req: Request<ParamsDictionary, any, UpdateIssueReqBody>,
  res: Response
) => {
  const { issueId } = req.params;
  const {
    type,
    priority,
    status,
    title,
    description,
    reporter,
    assignee,
    dueDate,
    updatedFields,
    userId,
  } = req.body;

  try {
    const user = getRequestUser(req);
    const { issue, project } = await getIssueForMember(issueId, user);
    if (assignee && !isProjectMember(project, assignee)) {
      return res
        .status(400)
        .json({ message: 'The assignee must be a member of this project' });
    }
    const previousAssignee = issue.assignee;

    const columns = await getProjectColumns(issue.project);
    if (!columns) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const source =
      findColumnOfIssue(columns, issue._id) ??
      findColumnByStatus(columns, issue.status);
    const destination = findColumnByStatus(columns, status);
    if (!destination) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    issue.type = type;
    issue.priority = priority;
    issue.status = toIssueStatus(destination.name);
    issue.title = title;
    issue.description = description || undefined;
    issue.reporter = new mongoose.Types.ObjectId(reporter);
    issue.assignee = assignee
      ? new mongoose.Types.ObjectId(assignee)
      : undefined;
    issue.dueDate = toDueDate(dueDate);
    if (destination.isDoneColumn && !source?.isDoneColumn) {
      issue.completedAt = new Date();
    }
    if (!destination.isDoneColumn && source?.isDoneColumn) {
      issue.completedAt = undefined;
    }
    await issue.save();

    if (!source || !source._id.equals(destination._id)) {
      await Project.updateOne(
        { _id: issue.project },
        { $pull: { 'columns.$[].issues': issue._id } }
      );
      await Project.updateOne(
        { _id: issue.project },
        { $push: { 'columns.$[col].issues': issue._id } },
        { arrayFilters: [{ 'col._id': destination._id }] }
      );
    }

    const projectHistory = await ProjectHistory.findOne({
      projectId: issue.project,
    });
    const history: History = {
      issueId: issue._id,
      issueTitle: issue.title,
      user: new mongoose.Types.ObjectId(userId),
      mutation: 'update',
      updatedFields,
      date: new Date(),
      isDeleted: false,
    };
    if (projectHistory) {
      projectHistory.history = [history, ...projectHistory.history];
      await projectHistory.save();
    }

    // Notify only after the update has been saved
    if (
      issue.assignee &&
      (!previousAssignee || !previousAssignee.equals(issue.assignee))
    ) {
      await notifyIssueAssigned({ issue, previousAssignee, actor: user });
    }
    if (source && !source._id.equals(destination._id)) {
      await notifyIssueStatusChanged({
        issue,
        columnName: destination.name,
        actor: user,
      });
    }

    return res.json(issue);
  } catch (err) {
    return sendError(res, err);
  }
};

type UpdateIssueStatusReqBody = {
  destinationColumnId: string;
  destinationIndex: number;
  userId: string;
};

const updateIssueStatus = async (
  req: Request<ParamsDictionary, any, UpdateIssueStatusReqBody>,
  res: Response
) => {
  const { destinationColumnId, destinationIndex, userId } = req.body;
  const { issueId } = req.params;

  if (!isValidObjectId(issueId)) {
    return res.status(400).json({ message: 'Invalid issue ID' });
  }

  try {
    const user = getRequestUser(req);
    const { issue } = await getIssueForMember(issueId, user);

    const columns = await getProjectColumns(issue.project);
    if (!columns) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const destination = columns.find((col) =>
      col._id.equals(destinationColumnId)
    );
    if (!destination) {
      return res.status(400).json({ message: 'Destination column not found' });
    }
    // The server determines the source column itself rather than trusting
    // the client, so a stale board cannot corrupt the column arrays.
    const source = findColumnOfIssue(columns, issue._id);

    issue.status = toIssueStatus(destination.name);
    if (destination.isDoneColumn && !source?.isDoneColumn) {
      issue.completedAt = new Date();
    }
    if (!destination.isDoneColumn && source?.isDoneColumn) {
      issue.completedAt = undefined;
    }
    await issue.save();

    await Project.updateOne(
      { _id: issue.project },
      { $pull: { 'columns.$[].issues': issue._id } }
    );
    await Project.updateOne(
      { _id: issue.project },
      {
        $push: {
          'columns.$[col].issues': {
            $each: [issue._id],
            $position: destinationIndex,
          },
        },
      },
      { arrayFilters: [{ 'col._id': destination._id }] }
    );

    const projectHistory = await ProjectHistory.findOne({
      projectId: issue.project,
    });
    const history: History = {
      issueId: issue._id,
      issueTitle: issue.title,
      user: new mongoose.Types.ObjectId(userId),
      mutation: 'update',
      updatedFields: ['status'],
      date: new Date(),
      isDeleted: false,
    };
    if (projectHistory) {
      projectHistory.history = [history, ...projectHistory.history];
      await projectHistory.save();
    }

    // Reordering within the same column is not a status change
    if (source && !source._id.equals(destination._id)) {
      await notifyIssueStatusChanged({
        issue,
        columnName: destination.name,
        actor: user,
      });
    }

    return res.json(issue);
  } catch (err) {
    return sendError(res, err);
  }
};

type PopulatedIssue = {
  _id: Types.ObjectId;
  type: IIssue['type'];
  title: IIssue['title'];
  project: Types.ObjectId;
};

type PopulatedProject = {
  _id: Types.ObjectId;
  name: IProject['name'];
  members: IProject['members'];
  description: IProject['description'];
  category: IProject['category'];
  columns: (Omit<IColumn, 'issues'> & { issues: PopulatedIssue[] })[];
};

const getAllIssues = async (req: Request, res: Response) => {
  const { orgId, userId } = req.query;

  if (!orgId || typeof orgId !== 'string') {
    return res.status(400).json({ message: 'Missing orgId' });
  }

  if (!userId || typeof userId !== 'string') {
    return res.status(400).json({ message: 'Missing userId' });
  }

  try {
    const org = await Organization.findOne({ _id: orgId })
      .select('projects')
      .lean();
    if (!org) {
      return res.status(404).json({ message: 'Organization not found' });
    }
    await ensureColumns(org.projects);

    const organization = await Organization.findOne({ _id: orgId }).populate<{
      projects: PopulatedProject[];
    }>({
      path: 'projects',
      populate: { path: 'columns.issues', select: 'type title project' },
    });

    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    const filteredProjects = organization.projects.filter((project) =>
      project.members.includes(new mongoose.Types.ObjectId(userId))
    );

    let allIssues: PopulatedIssue[] = [];
    filteredProjects.forEach((project) => {
      project.columns.forEach((column) => {
        allIssues = allIssues.concat(column.issues);
      });
    });

    return res.json(allIssues);
  } catch (err) {
    return sendError(res, err);
  }
};

export default {
  createIssue,
  getIssueById,
  deleteIssue,
  updateIssue,
  updateIssueStatus,
  getAllIssues,
};
