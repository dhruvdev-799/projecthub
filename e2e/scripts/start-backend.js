/* eslint-disable */
/*
Starts the ProjectHub API for end-to-end tests with an isolated database:
- E2E_MONGO_URI if set (must be local and contain "test"), otherwise a
  temporary local mongod that is deleted on exit.
- A known demo password (hashed) so tests can sign in as demo users.
- Emails are written to e2e/.mail (dev email provider) for the reset test.
*/
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const SERVER = path.join(ROOT, 'server');
const MAIL_DIR = path.join(__dirname, '..', '.mail');
// Temporary data lives in e2e/.tmp and is cleared at the start of every run,
// so nothing accumulates even if the process is killed abruptly
const TMP_ROOT = path.join(__dirname, '..', '.tmp');
fs.rmSync(TMP_ROOT, { recursive: true, force: true });
fs.mkdirSync(TMP_ROOT, { recursive: true });
const UPLOAD_DIR = fs.mkdtempSync(path.join(TMP_ROOT, 'uploads-'));
const bcrypt = require(path.join(SERVER, 'node_modules', 'bcryptjs'));

const API_PORT = process.env.E2E_API_PORT || '3299';
const CLIENT_URL = process.env.E2E_CLIENT_URL || 'http://localhost:3300';
const DEMO_PASSWORD = process.env.E2E_DEMO_PASSWORD || 'e2e-demo-password';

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
        if (Date.now() - started > timeoutMs) reject(new Error('mongod did not start'));
        else setTimeout(attempt, 200);
      });
    };
    attempt();
  });

(async () => {
  let mongod;
  let dbPath;
  let uri = process.env.E2E_MONGO_URI;
  if (uri) {
    if (!/^mongodb:\/\/(localhost|127\.0\.0\.1|mongo)(:\d+)?\/[^?]*test/i.test(uri)) {
      console.error('E2E_MONGO_URI must point at a local database whose name contains "test"');
      process.exit(1);
    }
  } else {
    const port = await freePort();
    dbPath = fs.mkdtempSync(path.join(TMP_ROOT, 'db-'));
    mongod = spawn(process.env.MONGOD_BIN || 'mongod', [
      '--port', String(port), '--dbpath', dbPath, '--bind_ip', '127.0.0.1', '--quiet',
    ], { stdio: 'ignore' });
    await waitForPort(port);
    uri = `mongodb://127.0.0.1:${port}/projecthub_e2e_test`;
  }

  fs.rmSync(MAIL_DIR, { recursive: true, force: true });

  const api = spawn(process.execPath, ['build/index.js'], {
    cwd: SERVER,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: API_PORT,
      MONGO_URI: uri,
      ORIGIN: CLIENT_URL,
      CLIENT_URL,
      ACCESS_TOKEN_SECRET: process.env.ACCESS_TOKEN_SECRET || 'e2e-access-token-secret',
      TOKEN_EXPIRE_TIME: '2h',
      DEMO_PASSWORD: bcrypt.hashSync(DEMO_PASSWORD, 10),
      EMAIL_PROVIDER: 'dev',
      DEV_MAIL_DIR: MAIL_DIR,
      UPLOAD_DIR,
      LOGIN_MAX_REQUESTS_PER_IP: '1000',
      RESET_MAX_REQUESTS_PER_IP: '1000',
    },
  });

  const cleanup = () => {
    api.kill('SIGTERM');
    if (mongod) mongod.kill('SIGTERM');
    setTimeout(() => {
      if (dbPath) fs.rmSync(dbPath, { recursive: true, force: true });
      fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
      process.exit(0);
    }, 500);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
  api.on('exit', (code) => {
    if (mongod) mongod.kill('SIGTERM');
    process.exit(code ?? 0);
  });
})();
