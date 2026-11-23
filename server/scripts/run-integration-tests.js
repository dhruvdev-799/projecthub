/* eslint-disable */
/*
Runs the API integration tests against an isolated, throwaway MongoDB.

- If TEST_MONGO_URI is set (e.g. a CI service container), it is used.
- Otherwise a temporary local `mongod` is started on a free port with its own
  data directory, and removed afterwards.

The tests themselves refuse to run unless the database is on localhost and
its name contains "test", so they can never touch a real database.
*/
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });

const waitForPort = (port, timeoutMs = 20000) =>
  new Promise((resolve, reject) => {
    const started = Date.now();
    const attempt = () => {
      const socket = net.connect(port, '127.0.0.1');
      socket.on('connect', () => {
        socket.end();
        resolve();
      });
      socket.on('error', () => {
        if (Date.now() - started > timeoutMs) {
          reject(new Error('mongod did not start in time'));
        } else {
          setTimeout(attempt, 200);
        }
      });
    };
    attempt();
  });

const run = (command, args, env) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'inherit', env });
    child.on('exit', (code) => resolve(code ?? 1));
  });

(async () => {
  let mongod;
  let dbPath;
  let uri = process.env.TEST_MONGO_URI;

  if (!uri) {
    const port = await freePort();
    dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'projecthub-test-db-'));
    mongod = spawn(
      process.env.MONGOD_BIN || 'mongod',
      ['--port', String(port), '--dbpath', dbPath, '--bind_ip', '127.0.0.1', '--quiet'],
      { stdio: 'ignore' }
    );
    mongod.on('error', (err) => {
      console.error(
        `Could not start mongod (${err.message}). Install MongoDB locally or set TEST_MONGO_URI.`
      );
      process.exit(1);
    });
    await waitForPort(port);
    uri = `mongodb://127.0.0.1:${port}/projecthub_test`;
    console.log(`Started temporary mongod on port ${port}`);
  }

  const pattern = process.argv[2] || 'build/tests/integration/**/*.test.js';
  const code = await run(
    process.execPath,
    ['--test', '--test-concurrency=1', pattern],
    { ...process.env, TEST_MONGO_URI: uri, NODE_ENV: 'test' }
  );

  if (mongod) {
    mongod.kill('SIGTERM');
    await new Promise((resolve) => mongod.on('exit', resolve));
    fs.rmSync(dbPath, { recursive: true, force: true });
  }
  process.exit(code);
})();
