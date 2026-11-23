import { NextFunction, Request, RequestHandler, Response } from 'express';

/** An error that maps to an HTTP status with a safe, user-facing message. */
export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Forwards errors from (async) route handlers to the error handler. */
export const asyncHandler =
  <P = Record<string, string>, ResBody = unknown, ReqBody = unknown>(
    handler: (
      req: Request<P, ResBody, ReqBody>,
      res: Response,
      next: NextFunction
    ) => unknown
  ): RequestHandler<P, ResBody, ReqBody> =>
  (req, res, next) => {
    Promise.resolve()
      .then(() => handler(req, res, next))
      .catch(next);
  };
