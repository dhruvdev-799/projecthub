/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-return */
// Test helper working with untyped JSON responses and Node's global fetch.
import 'module-alias/register';
import { Server } from 'http';
import { AddressInfo } from 'net';
import os from 'os';
import path from 'path';

import mongoose from 'mongoose';

/*
Starts the real Express app in-process against an isolated test database.

Safety: refuses to run unless TEST_MONGO_URI points at localhost / 127.0.0.1
(or the CI "mongo" service host) and the database name contains "test".
Each test file gets its own database, which is dropped afterwards.
*/

export type Json = Record<string, any>;

const SAFE_HOSTS = ['localhost', '127.0.0.1', 'mongo', 'mongodb'];

const assertSafeTestUri = (uri: string) => {
  const match = uri.match(
    /^mongodb:\/\/(?:[^@/]+@)?([^/:,?]+)(?::\d+)?\/([^?]*)/
  );
  if (!match) {
    throw new Error('TEST_MONGO_URI must be a mongodb:// URI with a database');
  }
  const [, host, dbName] = match;
  if (!SAFE_HOSTS.includes(host) || !/test/i.test(dbName)) {
    throw new Error(
      `Refusing to run tests against "${host}/${dbName}". Use a local database whose name contains "test".`
    );
  }
};

export const hasTestDatabase = () => Boolean(process.env.TEST_MONGO_URI);

export type TestContext = {
  baseUrl: string;
  close: () => Promise<void>;
};

export const startTestApp = async (suiteName: string): Promise<TestContext> => {
  const baseUri = process.env.TEST_MONGO_URI as string;
  assertSafeTestUri(baseUri);

  // Test-only configuration (set before the app modules are loaded)
  process.env.ACCESS_TOKEN_SECRET ??= 'test-access-token-secret';
  process.env.TOKEN_EXPIRE_TIME ??= '1h';
  process.env.ORIGIN ??= 'http://localhost:3000';
  process.env.CLIENT_URL ??= 'http://localhost:3000';
  process.env.EMAIL_PROVIDER = 'memory';
  // Suites make many invitation requests from 127.0.0.1
  process.env.INVITE_MAX_ATTEMPTS_PER_IP ??= '1000';
  process.env.UPLOAD_DIR ??= path.join(
    os.tmpdir(),
    `projecthub-test-uploads-${process.pid}`
  );

  // One database per test file and process
  const dbName = `projecthub_test_${suiteName}_${process.pid}`;
  const uri = baseUri.replace(/\/([^/?]*)(\?|$)/, `/${dbName}$2`);
  assertSafeTestUri(uri);

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  let server: Server;
  try {
    const { createApp } = await import('app');
    const app = createApp();
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
  } catch (err) {
    // Close the connection so a failed setup cannot hang the test run
    await mongoose.disconnect();
    throw err;
  }
  const { port } = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${port}/api`,
    close: async () => {
      await new Promise((resolve) => {
        server.close(resolve);
      });
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    },
  };
};

type FetchResponse = {
  status: number;
  headers: { get: (name: string) => string | null };
  text: () => Promise<string>;
  arrayBuffer: () => Promise<ArrayBuffer>;
};
declare const fetch: (url: string, init?: Json) => Promise<FetchResponse>;
declare const FormData: any;
declare const Blob: any;

export type ApiResponse = {
  status: number;
  data: any;
  headers: FetchResponse['headers'];
  raw: string;
};

export const createClient = (baseUrl: string) => {
  const request = async (
    method: string,
    url: string,
    { token, body, form }: { token?: string; body?: unknown; form?: any } = {}
  ): Promise<ApiResponse> => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${url}`, {
      method,
      headers,
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const raw = await res.text();
    let data: any = raw;
    try {
      data = JSON.parse(raw);
    } catch {
      // Non-JSON responses (CSV, files) are returned as text
    }
    return { status: res.status, data, headers: res.headers, raw };
  };
  return request;
};

export const fileForm = (
  fieldName: string,
  content: string | Buffer,
  filename: string,
  type: string,
  extra: Record<string, string> = {}
) => {
  const form = new FormData();
  form.append(fieldName, new Blob([content], { type }), filename);
  Object.entries(extra).forEach(([key, value]) => form.append(key, value));
  return form;
};

let userCounter = 0;

export type TestUser = {
  token: string;
  user: Json;
  email: string;
  password: string;
};

/** Registers a user via the API. */
export const registerUser = async (
  api: ReturnType<typeof createClient>,
  firstName = 'Test'
): Promise<TestUser> => {
  userCounter += 1;
  const email = `${firstName.toLowerCase()}${userCounter}.${
    process.pid
  }@example.test`;
  const password = 'correct-horse-1';
  const res = await api('POST', '/users/register', {
    body: { firstName, lastName: 'User', email, password },
  });
  if (res.status !== 200) {
    throw new Error(`register failed: ${res.status} ${res.raw}`);
  }
  return { token: res.data.token, user: res.data.user, email, password };
};

/**
 * Creates an organisation (owner becomes admin), a project and extra members
 * directly in the database. The app has no member-invite flow, so membership
 * is set up here.
 */
export const createProjectWithMembers = async (
  api: ReturnType<typeof createClient>,
  owner: TestUser,
  members: {
    user: TestUser;
    role: 'admin' | 'project manager' | 'member';
  }[] = []
) => {
  const orgRes = await api('PATCH', `/users/${owner.user._id}/org`, {
    token: owner.token,
    body: { org: 'Test Org', position: 'Lead', role: 'admin' },
  });
  if (orgRes.status !== 200) throw new Error(`org failed: ${orgRes.raw}`);
  const orgId = orgRes.data.org._id as string;

  const projectRes = await api('POST', '/projects', {
    token: owner.token,
    body: {
      name: 'Test Project',
      description: 'Integration test project',
      category: 'software',
      orgId,
      userId: owner.user._id,
    },
  });
  if (projectRes.status !== 200) {
    throw new Error(`project failed: ${projectRes.raw}`);
  }
  const projectId = projectRes.data._id as string;

  const User = mongoose.model('User');
  const Project = mongoose.model('Project');
  const Organization = mongoose.model('Organization');
  await Promise.all(
    members.map(async ({ user, role }) => {
      await User.updateOne(
        { _id: user.user._id },
        { org: orgId, role, position: 'Engineer', completedWelcome: true }
      );
      await Project.updateOne(
        { _id: projectId },
        { $addToSet: { members: user.user._id } }
      );
      await Organization.updateOne(
        { _id: orgId },
        { $addToSet: { members: user.user._id } }
      );
    })
  );

  const project = await api(
    'GET',
    `/projects/${projectId}?userId=${owner.user._id as string}`,
    { token: owner.token }
  );
  return { orgId, projectId, project: project.data as Json };
};

/** Creates an issue in the first column of the project. */
export const createIssue = async (
  api: ReturnType<typeof createClient>,
  owner: TestUser,
  projectId: string,
  overrides: Json = {}
) => {
  const res = await api('POST', '/issues', {
    token: owner.token,
    body: {
      project: projectId,
      title: 'Integration issue',
      type: 'task',
      priority: 'medium',
      status: 'to do',
      reporter: owner.user._id,
      ...overrides,
    },
  });
  if (res.status !== 200) throw new Error(`issue failed: ${res.raw}`);
  return res.data as Json;
};
