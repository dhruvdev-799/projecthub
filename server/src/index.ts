import 'module-alias/register';

import { createApp } from 'app';
import connectDB from 'config/database';
import env from 'config/env';
import { sweepOrphanedFiles } from 'utils/issueCleanup';

const initializeServer = async () => {
  const app = createApp();

  await connectDB();

  const { port } = env;
  app.listen(port, () => {
    console.log(`Listening on port ${port}`);
  });

  // Periodically remove attachment files whose records have expired
  const sweep = () =>
    sweepOrphanedFiles().catch((err) =>
      console.log('Attachment cleanup failed', err)
    );
  setTimeout(sweep, 60 * 1000).unref();
  setInterval(sweep, 6 * 60 * 60 * 1000).unref();
};

initializeServer().catch(console.log);
