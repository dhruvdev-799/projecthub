import { ErrorRequestHandler } from 'express';
import multer from 'multer';

import { HttpError } from 'utils/httpError';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ message: 'The file is too large' });
    }
    return res.status(400).json({ message: 'Invalid file upload' });
  }

  // Malformed JSON bodies
  if ((err as { type?: string }).type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid request body' });
  }

  // Never leak internal details to the client
  console.log(err);
  return res.status(500).json({ message: 'Server error' });
};
