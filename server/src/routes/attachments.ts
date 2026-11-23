import express from 'express';
import multer from 'multer';

import { uploadConfig } from 'config/uploads';
import attachmentsController from 'controllers/attachments';
import { asyncHandler } from 'utils/httpError';

const router = express.Router();

// Files are held in memory only long enough to validate and store them
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: uploadConfig.maxAttachmentBytes, files: 1, fields: 5 },
});

// GET /api/issues/:issueId/attachments
router.get(
  '/:issueId/attachments',
  asyncHandler(attachmentsController.getAttachments)
);

// POST /api/issues/:issueId/attachments
router.post(
  '/:issueId/attachments',
  upload.single('file'),
  asyncHandler(attachmentsController.uploadAttachment)
);

// GET /api/issues/:issueId/attachments/:attachmentId/download
router.get(
  '/:issueId/attachments/:attachmentId/download',
  asyncHandler(attachmentsController.downloadAttachment)
);

// DELETE /api/issues/:issueId/attachments/:attachmentId
router.delete(
  '/:issueId/attachments/:attachmentId',
  asyncHandler(attachmentsController.deleteAttachment)
);

export default router;
