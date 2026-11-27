import express from 'express';
import multer from 'multer';

import { uploadConfig } from 'config/uploads';
import columnsController from 'controllers/columns';
import importExportController from 'controllers/importExport';
import projectHistoryController from 'controllers/projectHistory';
import projectsController from 'controllers/projects';
import {
  createColumnSchema,
  projectMembersSchema,
  renameColumnSchema,
  reorderColumnsSchema,
} from 'lib/zod';
import {
  authorizeProjectRoles,
  validateObjectIdParams,
} from 'middleware/authorize';
import { validate } from 'middleware/validate';
import { asyncHandler } from 'utils/httpError';

const router = express.Router();

// GET /api/org/:orgId/projects
router.get('/', projectsController.getProjectsByOrgId);

// POST /api/projects
router.post('/', projectsController.createProject);

// GET /api/projects/:projectId
router.get('/:projectId', projectsController.getProjectById);

// GET /api/projects/:projectId/history
router.get('/:projectId/history', projectHistoryController.getProjectHistory);

// PATCH /api/projects/:projectId
router.patch('/:projectId', projectsController.updateProject);

// DELETE /api/projects/:projectId
router.delete('/:projectId', projectsController.deleteProject);

// Board column management: admins and project managers who are project members
const canManageColumns = authorizeProjectRoles(['admin', 'project manager']);

// POST /api/projects/:projectId/columns
router.post(
  '/:projectId/columns',
  validateObjectIdParams('projectId'),
  canManageColumns,
  validate(createColumnSchema),
  columnsController.createColumn
);

// PATCH /api/projects/:projectId/columns/order
// (registered before /:columnId so "order" is not treated as a column ID)
router.patch(
  '/:projectId/columns/order',
  validateObjectIdParams('projectId'),
  canManageColumns,
  validate(reorderColumnsSchema),
  columnsController.reorderColumns
);

// PATCH /api/projects/:projectId/columns/:columnId
router.patch(
  '/:projectId/columns/:columnId',
  validateObjectIdParams('projectId', 'columnId'),
  canManageColumns,
  validate(renameColumnSchema),
  columnsController.renameColumn
);

// DELETE /api/projects/:projectId/columns/:columnId?moveTo=<columnId>
router.delete(
  '/:projectId/columns/:columnId',
  validateObjectIdParams('projectId', 'columnId'),
  canManageColumns,
  columnsController.deleteColumn
);

// PUT /api/projects/:projectId/members (admins and project managers)
router.put(
  '/:projectId/members',
  validate(projectMembersSchema),
  asyncHandler(projectsController.updateProjectMembers)
);

// GET /api/projects/:projectId/export?format=csv|json
router.get(
  '/:projectId/export',
  asyncHandler(importExportController.exportIssues)
);

const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: uploadConfig.maxImportBytes, files: 1, fields: 10 },
});

// POST /api/projects/:projectId/import/jira
router.post(
  '/:projectId/import/jira',
  importUpload.single('file'),
  asyncHandler(importExportController.importJira)
);

export default router;
