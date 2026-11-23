import fs from 'fs';
import path from 'path';

import { APIRequestContext, Page } from '@playwright/test';

export const API = `http://127.0.0.1:${process.env.E2E_API_PORT || '3299'}/api`;
export const DEMO_PASSWORD =
  process.env.E2E_DEMO_PASSWORD || 'e2e-demo-password';
const MAIL_DIR = path.join(__dirname, '..', '.mail');

type Member = {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
};

export type DemoOrg = {
  token: string;
  user: { _id: string; org: { _id: string } };
  members: Member[];
  projects: {
    _id: string;
    name: string;
    columns: {
      _id: string;
      name: string;
      issues: { _id: string; title: string; assignee?: string }[];
    }[];
  }[];
};

/** Creates a fresh demo organisation (3 users, 2 projects) via the API. */
export const createDemoOrg = async (
  request: APIRequestContext
): Promise<DemoOrg> => {
  const demo = await (await request.post(`${API}/users/demo`)).json();
  const headers = { Authorization: `Bearer ${demo.token as string}` };
  const org = await (
    await request.get(`${API}/organizations/${demo.user.org._id as string}`, {
      headers,
    })
  ).json();
  const { projects } = await (
    await request.get(
      `${API}/org/${demo.user.org._id as string}/projects?userId=${
        demo.user._id as string
      }`,
      { headers }
    )
  ).json();
  return { token: demo.token, user: demo.user, members: org.members, projects };
};

export const memberNamed = (org: DemoOrg, firstName: string) =>
  org.members.find((m) => m.firstName === firstName) as Member;

/** Logs in through the API and returns a session token. */
export const apiLogin = async (
  request: APIRequestContext,
  email: string,
  password: string
) => {
  const res = await request.post(`${API}/users/login`, {
    data: { email, password },
  });
  return (await res.json()).token as string;
};

/** Starts the page already signed in with the given token. */
export const signInWithToken = async (page: Page, token: string) => {
  await page.addInitScript((value) => {
    window.localStorage.setItem('project_hub_token', JSON.stringify(value));
  }, token);
};

/** Waits for the newest email to an address in the dev outbox. */
export const waitForEmail = async (to: string, timeoutMs = 10_000) => {
  const started = Date.now();
  for (;;) {
    if (fs.existsSync(MAIL_DIR)) {
      const messages = fs
        .readdirSync(MAIL_DIR)
        .filter((file) => file.endsWith('.json'))
        .sort()
        .map((file) =>
          JSON.parse(fs.readFileSync(path.join(MAIL_DIR, file), 'utf8'))
        )
        .filter((message) => message.to === to);
      if (messages.length > 0)
        return messages[messages.length - 1] as {
          text: string;
          subject: string;
        };
    }
    if (Date.now() - started > timeoutMs) throw new Error(`No email for ${to}`);
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });
  }
};
