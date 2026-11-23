import fs from 'fs';
import path from 'path';

import { expect, test } from '@playwright/test';

import {
  API,
  apiLogin,
  createDemoOrg,
  DEMO_PASSWORD,
  memberNamed,
  signInWithToken,
  waitForEmail,
} from './helpers';

// Each test creates its own demo organisation, so tests are independent.

test('user can sign in with email and password', async ({ page, request }) => {
  const org = await createDemoOrg(request);
  const alice = memberNamed(org, 'Alice');

  await page.goto('/login');
  await page.getByLabel('Email').fill(alice.email);
  await page.getByLabel('Password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign In' }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole('heading', { name: 'Dashboard', level: 1 })
  ).toBeVisible();
  await expect(page.getByText('Alice Turner').first()).toBeVisible();
});

test('opens a project, creates an issue and edits it', async ({
  page,
  request,
}) => {
  const org = await createDemoOrg(request);
  await signInWithToken(page, org.token);

  await page.goto('/dashboard');
  await page.getByRole('link', { name: 'Explore ProjectHub' }).first().click();
  await expect(
    page.getByRole('heading', { name: 'Explore ProjectHub' })
  ).toBeVisible();

  await page.getByRole('button', { name: 'New issue' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('E2E created issue');
  await dialog.getByRole('button', { name: 'Create issue' }).click();
  await expect(dialog).toBeHidden();

  // Board cards are the draggable elements (the success toast repeats the title)
  const cardWith = (title: string) =>
    page
      .locator('div[data-rbd-drag-handle-draggable-id]')
      .filter({ hasText: title });
  await expect(cardWith('E2E created issue')).toBeVisible();
  await cardWith('E2E created issue').click();

  const details = page.getByRole('dialog');
  await expect(
    details.getByRole('heading', { name: 'Issue Details' })
  ).toBeVisible();
  await details.getByLabel('Title').fill('E2E edited issue');
  await details.getByRole('button', { name: 'Update' }).click();
  await expect(details).toBeHidden();
  await expect(cardWith('E2E edited issue')).toBeVisible();
  await expect(cardWith('E2E created issue')).toHaveCount(0);
});

test('a comment notifies the assignee, who can open it from the bell', async ({
  page,
  browser,
  request,
}) => {
  const org = await createDemoOrg(request);
  const project = org.projects.find((p) => p.name === 'Explore ProjectHub');
  const alice = memberNamed(org, 'Alice');
  const aliceIssue = project?.columns
    .flatMap((column) => column.issues)
    .find((issue) => issue.assignee === alice._id);
  expect(aliceIssue).toBeTruthy();

  // John (the demo admin) comments on Alice's issue
  await signInWithToken(page, org.token);
  await page.goto(
    `/projects/${project?._id as string}?selectedIssue=${
      aliceIssue?._id as string
    }`
  );
  const details = page.getByRole('dialog');
  await details
    .getByRole('textbox', { name: 'Write a comment' })
    .fill('E2E: please review this');
  await details.getByRole('button', { name: 'Comment' }).click();
  await expect(details.getByText('E2E: please review this')).toBeVisible();
  await expect(
    details.getByRole('tab', { name: 'Comments (1)' })
  ).toBeVisible();

  // Alice sees the notification in a separate session
  const aliceContext = await browser.newContext();
  const alicePage = await aliceContext.newPage();
  await signInWithToken(
    alicePage,
    await apiLogin(request, alice.email, DEMO_PASSWORD)
  );
  await alicePage.goto('/dashboard');
  const bell = alicePage.getByRole('button', {
    name: 'Notifications, 1 unread',
  });
  await expect(bell).toBeVisible();
  await bell.click();
  await alicePage
    .getByRole('button', { name: /Unread: John Doe commented on/ })
    .click();
  await expect(alicePage).toHaveURL(/selectedIssue=/);
  await expect(alicePage.getByText('E2E: please review this')).toBeVisible();
  // Close the issue dialog, then the bell shows nothing unread
  await alicePage.keyboard.press('Escape');
  await expect(
    alicePage.getByRole('button', { name: 'Notifications, none unread' })
  ).toBeVisible();
  await aliceContext.close();
});

test('uploads an allowed attachment and rejects a disallowed one', async ({
  page,
  request,
}) => {
  const org = await createDemoOrg(request);
  const project = org.projects[0];
  const issue = project.columns[0].issues[0];
  await signInWithToken(page, org.token);
  await page.goto(`/projects/${project._id}?selectedIssue=${issue._id}`);

  const details = page.getByRole('dialog');
  await details.getByRole('tab', { name: /Attachments/ }).click();
  await page.locator('input[type="file"]').setInputFiles([
    {
      name: 'e2e-notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('E2E attachment'),
    },
    {
      name: 'malware.exe',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('MZ'),
    },
  ]);
  await expect(
    details.getByRole('button', { name: 'Download e2e-notes.txt' }).first()
  ).toBeVisible();
  await expect(
    details.getByText('malware.exe is not an allowed file type')
  ).toBeVisible();
  await expect(
    details.getByRole('tab', { name: 'Attachments (1)' })
  ).toBeVisible();
});

test('exports project issues as CSV', async ({ page, request }) => {
  const org = await createDemoOrg(request);
  const project = org.projects[0];
  await signInWithToken(page, org.token);
  await page.goto(`/projects/${project._id}`);

  await page.getByRole('button', { name: 'Export / Import' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Export as CSV/ }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(
    /^projecthub-.*-issues-\d{4}-\d{2}-\d{2}\.csv$/
  );
  const content = fs.readFileSync((await download.path()) as string, 'utf8');
  expect(content).toContain('Issue ID,Title,Description,Type,Priority,Status');
  expect(content).toContain(project.columns[0].issues[0].title);
  await expect(page.getByText('Export ready')).toBeVisible();
});

test('imports a Jira CSV with preview, mapping and validation', async ({
  page,
  request,
}) => {
  const org = await createDemoOrg(request);
  const project = org.projects[0];
  await signInWithToken(page, org.token);
  await page.goto(`/projects/${project._id}/import`);

  await page
    .locator('input[type="file"]')
    .setInputFiles(path.join(__dirname, '..', 'fixtures', 'jira-export.csv'));

  // Map the unknown Jira status to a board column
  await expect(page.getByText('Waiting for Vendor (1 issue)')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Check issues' })
  ).toBeDisabled();
  await page.getByLabel('Waiting for Vendor (1 issue)').click();
  await page.getByRole('option', { name: 'In Review' }).click();
  await page.getByRole('button', { name: 'Check issues' }).click();

  await expect(page.getByText('3 ready to import')).toBeVisible();
  await expect(page.getByText('1 will be skipped')).toBeVisible();
  await expect(page.getByText('Title (Summary) is empty')).toBeVisible();
  await page.getByRole('button', { name: 'Import 3 issues' }).click();

  await expect(page.getByText('Imported 3 of 4 issues')).toBeVisible();
  await page.getByRole('link', { name: 'Open board' }).click();
  await expect(page.getByText('E2E Safari drag bug')).toBeVisible();
  await expect(page.getByText('E2E vendor contract')).toBeVisible();
});

test('resets a forgotten password using the emailed link', async ({
  page,
  request,
}) => {
  const email = `e2e.reset.${Date.now()}@example.test`;
  const register = await request.post(`${API}/users/register`, {
    data: {
      firstName: 'Reset',
      lastName: 'Tester',
      email,
      password: 'original-pass-1',
    },
  });
  expect(register.ok()).toBeTruthy();

  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();

  const message = await waitForEmail(email);
  const link = message.text.match(
    /https?:\/\/\S+reset-password\?token=[a-f0-9]{64}/
  )?.[0];
  expect(link).toBeTruthy();

  await page.goto(link as string);
  await expect(page).toHaveURL(/\/reset-password$/);
  await page
    .getByLabel('New password', { exact: true })
    .fill('brand-new-pass-2');
  await page.getByLabel('Confirm new password').fill('brand-new-pass-2');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByText('Password updated')).toBeVisible();

  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('brand-new-pass-2');
  await page.getByRole('button', { name: 'Sign In' }).click();
  // New accounts continue to onboarding after signing in
  await expect(page).toHaveURL(/\/(welcome|dashboard)$/);

  const oldPassword = await request.post(`${API}/users/login`, {
    data: { email, password: 'original-pass-1' },
  });
  expect(oldPassword.status()).toBe(401);
});
