import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';

import Issue from 'models/issues';
import Project from 'models/projects';
import {
  columnNameRegex,
  ensureColumns,
  isValidObjectId,
  normalizeColumnName,
  toIssueStatus,
} from 'utils/columns';
import { PUBLIC_USER_FIELDS } from 'utils/orgMembers';

const { ObjectId } = mongoose.Types;

const findPopulatedProject = (projectId: string) =>
  Project.findById(projectId)
    .populate({ path: 'members', select: PUBLIC_USER_FIELDS })
    .populate('columns.issues');

// POST /api/projects/:projectId/columns
const createColumn = async (
  req: Request<{ projectId: string }, unknown, { name: string }>,
  res: Response,
  next: NextFunction
) => {
  const { projectId } = req.params;
  const name = normalizeColumnName(req.body.name);

  try {
    await ensureColumns([projectId]);

    // Conditional update: only matches if no column already has this name
    const result = await Project.updateOne(
      { _id: projectId, 'columns.name': { $not: columnNameRegex(name) } },
      {
        $push: {
          columns: { name, issues: [], isDoneColumn: false },
        },
      },
      { runValidators: true }
    );

    if (result.matchedCount === 0) {
      return res
        .status(409)
        .json({ message: `A column named "${name}" already exists` });
    }

    const project = await findPopulatedProject(projectId);
    return res.status(201).json(project);
  } catch (err) {
    return next(err);
  }
};

// PATCH /api/projects/:projectId/columns/:columnId
const renameColumn = async (
  req: Request<{ projectId: string; columnId: string }, unknown, { name: string }>,
  res: Response,
  next: NextFunction
) => {
  const { projectId, columnId } = req.params;
  const name = normalizeColumnName(req.body.name);

  try {
    await ensureColumns([projectId]);

    const project = await Project.findOne({
      _id: projectId,
      'columns._id': columnId,
    })
      .select('columns')
      .lean();
    if (!project) {
      return res.status(404).json({ message: 'Column not found' });
    }

    // Matches only while no *other* column has the requested name
    const result = await Project.updateOne(
      {
        _id: projectId,
        'columns._id': columnId,
        columns: {
          $not: {
            $elemMatch: {
              _id: { $ne: new ObjectId(columnId) },
              name: columnNameRegex(name),
            },
          },
        },
      },
      { $set: { 'columns.$[col].name': name } },
      { arrayFilters: [{ 'col._id': new ObjectId(columnId) }] }
    );

    if (result.matchedCount === 0) {
      return res
        .status(409)
        .json({ message: `A column named "${name}" already exists` });
    }

    // Keep the denormalised Issue.status label in sync with the column name
    const column = project.columns.find((col) => col._id.equals(columnId));
    if (column && column.issues.length > 0) {
      await Issue.updateMany(
        { _id: { $in: column.issues }, project: projectId },
        { $set: { status: toIssueStatus(name) } }
      );
    }

    const updatedProject = await findPopulatedProject(projectId);
    return res.json(updatedProject);
  } catch (err) {
    return next(err);
  }
};

// DELETE /api/projects/:projectId/columns/:columnId?moveTo=<columnId>
const deleteColumn = async (
  req: Request<{ projectId: string; columnId: string }>,
  res: Response,
  next: NextFunction
) => {
  const { projectId, columnId } = req.params;
  const { moveTo } = req.query;

  if (typeof moveTo !== 'undefined' && !isValidObjectId(moveTo)) {
    return res.status(400).json({ message: 'Invalid moveTo column ID' });
  }

  try {
    await ensureColumns([projectId]);

    const project = await Project.findById(projectId).select('columns').lean();
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const column = project.columns.find((col) => col._id.equals(columnId));
    if (!column) {
      return res.status(404).json({ message: 'Column not found' });
    }
    if (column.isDoneColumn) {
      return res.status(400).json({
        message:
          'The completion column cannot be deleted. Rename it instead if needed.',
      });
    }
    if (project.columns.length <= 1) {
      return res
        .status(400)
        .json({ message: 'A board must have at least one column' });
    }

    // Empty column: remove it directly
    if (column.issues.length === 0) {
      const result = await Project.updateOne(
        { _id: projectId, columns: { $elemMatch: { _id: columnId, issues: { $size: 0 } } } },
        { $pull: { columns: { _id: new ObjectId(columnId) } } }
      );
      if (result.matchedCount === 0) {
        return res.status(409).json({
          message: 'The column changed while deleting. Please try again.',
        });
      }
      const updatedProject = await findPopulatedProject(projectId);
      return res.json(updatedProject);
    }

    // Non-empty column: issues must be moved, never deleted
    if (!moveTo) {
      return res.status(400).json({
        message:
          'This column contains issues. Choose a column to move them to (moveTo).',
      });
    }
    if (moveTo === columnId) {
      return res
        .status(400)
        .json({ message: 'Issues cannot be moved to the column being deleted' });
    }
    const target = project.columns.find((col) => col._id.equals(moveTo));
    if (!target) {
      return res.status(404).json({ message: 'Target column not found' });
    }

    const sourceId = new ObjectId(columnId);
    const targetId = new ObjectId(moveTo);

    // Single atomic pipeline update: append the source column's issues to the
    // target column and remove the source column.
    const result = await Project.updateOne(
      { _id: projectId, 'columns._id': { $all: [sourceId, targetId] } },
      [
        {
          $set: {
            columns: {
              $let: {
                vars: {
                  sourceIssues: {
                    $let: {
                      vars: {
                        source: {
                          $arrayElemAt: [
                            {
                              $filter: {
                                input: '$columns',
                                cond: { $eq: ['$$this._id', sourceId] },
                              },
                            },
                            0,
                          ],
                        },
                      },
                      in: { $ifNull: ['$$source.issues', []] },
                    },
                  },
                },
                in: {
                  $map: {
                    input: {
                      $filter: {
                        input: '$columns',
                        cond: { $ne: ['$$this._id', sourceId] },
                      },
                    },
                    as: 'col',
                    in: {
                      $cond: [
                        { $eq: ['$$col._id', targetId] },
                        {
                          $mergeObjects: [
                            '$$col',
                            {
                              issues: {
                                $concatArrays: ['$$col.issues', '$$sourceIssues'],
                              },
                            },
                          ],
                        },
                        '$$col',
                      ],
                    },
                  },
                },
              },
            },
          },
        },
      ]
    );

    if (result.matchedCount === 0) {
      return res.status(409).json({
        message: 'The board changed while deleting. Please try again.',
      });
    }

    // Update the moved issues' status label and completion date
    await Issue.updateMany(
      { _id: { $in: column.issues }, project: projectId },
      { $set: { status: toIssueStatus(target.name) } }
    );
    if (target.isDoneColumn) {
      await Issue.updateMany(
        {
          _id: { $in: column.issues },
          project: projectId,
          completedAt: { $exists: false },
        },
        { $set: { completedAt: new Date() } }
      );
    }

    const updatedProject = await findPopulatedProject(projectId);
    return res.json(updatedProject);
  } catch (err) {
    return next(err);
  }
};

// PATCH /api/projects/:projectId/columns/order
const reorderColumns = async (
  req: Request<{ projectId: string }, unknown, { columnIds: string[] }>,
  res: Response,
  next: NextFunction
) => {
  const { projectId } = req.params;
  const { columnIds } = req.body;

  try {
    await ensureColumns([projectId]);

    const project = await Project.findById(projectId).select('columns').lean();
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    // Must be an exact permutation of the project's current column IDs
    const currentIds = new Set(project.columns.map((col) => col._id.toString()));
    const isPermutation =
      columnIds.length === currentIds.size &&
      columnIds.every((id) => currentIds.has(id));
    if (!isPermutation) {
      return res.status(400).json({
        message:
          'columnIds must contain every column of the project exactly once',
      });
    }

    const orderedIds = columnIds.map((id) => new ObjectId(id));

    // Reorders only the column subdocuments; issue arrays are carried over
    // unchanged so no issue status can be affected.
    const result = await Project.updateOne(
      {
        _id: projectId,
        'columns._id': { $all: orderedIds },
        columns: { $size: orderedIds.length },
      },
      [
        {
          $set: {
            columns: {
              $map: {
                input: orderedIds,
                as: 'id',
                in: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: '$columns',
                        cond: { $eq: ['$$this._id', '$$id'] },
                      },
                    },
                    0,
                  ],
                },
              },
            },
          },
        },
      ]
    );

    if (result.matchedCount === 0) {
      return res.status(409).json({
        message: 'The board changed while reordering. Please refresh.',
      });
    }

    const updatedProject = await findPopulatedProject(projectId);
    return res.json(updatedProject);
  } catch (err) {
    return next(err);
  }
};

export default {
  createColumn,
  renameColumn,
  deleteColumn,
  reorderColumns,
};
