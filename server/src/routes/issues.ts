import express from 'express';

import issuesController from 'controllers/issues';
import {
  createIssueSchema,
  updateIssueSchema,
  updateIssueStatusSchema,
} from 'lib/zod';
import { validate } from 'middleware/validate';

const router = express.Router();

// GET /api/issues
router.get('/', issuesController.getAllIssues);

// POST /api/issues
router.post('/', validate(createIssueSchema), issuesController.createIssue);

// GET /api/issues/:issueId
router.get('/:issueId', issuesController.getIssueById);

// DELETE /api/issues/:issueId
router.delete('/:issueId', issuesController.deleteIssue);

// PATCH /api/issues/:issueId
router.patch(
  '/:issueId',
  validate(updateIssueSchema),
  issuesController.updateIssue
);

// PATCH /api/issues/:issueId/status
router.patch(
  '/:issueId/status',
  validate(updateIssueStatusSchema),
  issuesController.updateIssueStatus
);

export default router;
