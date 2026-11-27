import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import passport from 'passport';

import env from 'config/env';
import { jwtStrategy } from 'lib/passport';
import { errorHandler } from 'middleware/errorHandler';
import { verifyToken } from 'middleware/verifyToken';
import attachmentRoutes from 'routes/attachments';
import commentRoutes from 'routes/comments';
import invitationRoutes from 'routes/invitations';
import issueRoutes from 'routes/issues';
import notificationRoutes from 'routes/notifications';
import organizationRoutes from 'routes/organizations';
import projectRoutes from 'routes/projects';
import userRoutes from 'routes/users';

/** Builds the Express application (used by the server and by tests). */
export const createApp = () => {
  passport.use(jwtStrategy);

  const app = express();

  // Needed for correct client IPs (rate limiting) behind a reverse proxy
  if (env.trustProxy) {
    app.set('trust proxy', env.trustProxy);
  }

  app.use(express.json({ limit: '1mb' }));
  app.use(
    cors({
      origin: env.cors.origin,
      optionsSuccessStatus: 200,
      exposedHeaders: ['Content-Disposition', 'Retry-After'],
    })
  );
  app.use(helmet());
  app.use(compression());

  // Lightweight readiness check (used by E2E tests and deployment checks)
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

  app.use('/api/users', userRoutes);
  app.use('/api/invitations', invitationRoutes);
  app.use(
    '/api/org/:orgId/projects',
    verifyToken(),
    (req, res, next) => {
      req.orgId = req.params.orgId;
      next();
    },
    projectRoutes
  );
  app.use('/api/projects', verifyToken(), projectRoutes);
  app.use('/api/issues', verifyToken(), commentRoutes);
  app.use('/api/issues', verifyToken(), attachmentRoutes);
  app.use('/api/issues', verifyToken(), issueRoutes);
  app.use('/api/organizations', verifyToken(), organizationRoutes);
  app.use('/api/notifications', verifyToken(), notificationRoutes);

  app.use(errorHandler);

  return app;
};
