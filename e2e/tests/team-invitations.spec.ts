import { Browser, expect, Page, test } from '@playwright/test';

import { API, signInWithToken, waitForEmail } from './helpers';

/*
The complete team workflow with two real accounts, driven through the UI:
an admin invites Alice and Bob by email, both activate their accounts from
the emailed link, the admin adds them to a project, and they collaborate on
an issue with in-app notifications.
*/

test.describe.configure({ mode: 'serial' });

const stamp = Date.now();
const alice = {
  first: 'Alice',
  last: `Invitee${stamp}`,
  email: `alice.${stamp}@example.test`,
  password: 'alice-pass-123',
};
const bob = {
  first: 'Bob',
  last: `Invitee${stamp}`,
  email: `bob.${stamp}@example.test`,
  password: 'bob-pass-1234',
};
const ISSUE = `Shared issue ${stamp}`;

const linkFromEmail = async (to: string) => {
  const email = await waitForEmail(to);
  const link = email.text.match(/https?:\/\/\S+\/invite\?token=[a-f0-9]{64}/)?.[0];
  expect(link, 'invitation link in email').toBeTruthy();
  expect(email.subject).toMatch(/invited to E2E Team Org/);
  return link as string;
};

const inviteThroughUi = async (
  page: Page,
  person: typeof alice,
  role?: 'Project Manager'
) => {
  await page.getByRole('button', { name: 'Invite member' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('First name').fill(person.first);
  await dialog.getByLabel('Last name').fill(person.last);
  await dialog.getByLabel('Email').fill(person.email);
  if (role) {
    await dialog.locator('input.mantine-Input-input').nth(3).click();
    await page.getByRole('option', { name: role }).click();
  }
  await dialog.getByRole('button', { name: 'Send invitation' }).click();
  await expect(dialog.getByText(`Invitation sent to`)).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toBeHidden();
  const row = page.getByRole('table', { name: 'Invitations' }).getByRole('row', {
    name: new RegExp(person.email),
  });
  await expect(row.getByText('Pending')).toBeVisible();
};

/** Opens the emailed link in a fresh browser, activates and signs in. */
const activate = async (browser: Browser, link: string, person: typeof alice) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(link);
  await expect(page.getByText('E2E Team Org')).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveValue(person.email);
  // The token is removed from the address bar
  await expect(page).toHaveURL(/\/invite$/);
  await page.getByLabel('Password', { exact: true }).fill(person.password);
  await page.getByLabel('Confirm password').fill(person.password);
  await page.getByRole('button', { name: 'Activate account' }).click();
  await expect(page.getByText('Account activated')).toBeVisible();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByLabel('Email')).toHaveValue(person.email);
  await page.getByLabel('Password').fill(person.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return { context, page };
};

test('admin invites two people who activate, collaborate and get notified', async ({
  page,
  browser,
  request,
}) => {
  // Step 1: a real admin with an organization and a project
  const adminEmail = `admin.${stamp}@example.test`;
  const registered = await (
    await request.post(`${API}/users/register`, {
      data: { firstName: 'Ada', lastName: 'Admin', email: adminEmail, password: 'admin-pass-123' },
    })
  ).json();
  const auth = { Authorization: `Bearer ${registered.token as string}` };
  const org = await (
    await request.patch(`${API}/users/${registered.user._id as string}/org`, {
      headers: auth,
      data: { org: 'E2E Team Org', position: 'Lead', role: 'admin' },
    })
  ).json();
  const project = await (
    await request.post(`${API}/projects`, {
      headers: auth,
      data: {
        name: 'Team Collaboration',
        description: 'Two-user workflow',
        category: 'software',
        orgId: org.org._id,
        userId: registered.user._id,
      },
    })
  ).json();

  await signInWithToken(page, registered.token);
  await page.goto('/admin-settings');
  await expect(page.getByRole('heading', { name: 'Admin Settings' })).toBeVisible();

  // Steps 2-4: invite Alice; she activates from the emailed link
  await inviteThroughUi(page, alice);
  // No account exists before acceptance
  const early = await request.post(`${API}/users/login`, {
    data: { email: alice.email, password: alice.password },
  });
  expect(early.status()).toBe(401);
  const aliceLink = await linkFromEmail(alice.email);
  const a = await activate(browser, aliceLink, alice);

  // Steps 5-6: invite Bob as a project manager; he activates
  await inviteThroughUi(page, bob, 'Project Manager');
  const b = await activate(browser, await linkFromEmail(bob.email), bob);

  // Both invitations are accepted and both people are active members
  await page.reload();
  const invitations = page.getByRole('table', { name: 'Invitations' });
  await expect(invitations.getByRole('row', { name: new RegExp(alice.email) }).getByText('Accepted')).toBeVisible();
  await expect(invitations.getByRole('row', { name: new RegExp(bob.email) }).getByText('Accepted')).toBeVisible();
  const aliceMember = page.getByRole('row', { name: new RegExp(`Alice ${alice.last}`) }).first();
  await expect(aliceMember.getByText('Active')).toBeVisible();

  // Step 7: the admin adds both to the project
  await page.goto('/project-management');
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Manage Members' }).click();
  const membersDialog = page.getByRole('dialog');
  for (const person of [alice, bob]) {
    await membersDialog.getByText('Project members', { exact: true }).click();
    await page.keyboard.type(person.first);
    await page.getByRole('option', { name: new RegExp(`${person.first} ${person.last}`) }).click();
  }
  await membersDialog.getByRole('button', { name: 'Save members' }).click();
  await expect(membersDialog).toBeHidden();

  // Step 8: Alice creates an issue and assigns it to Bob
  await a.page.goto(`/projects/${project._id as string}`);
  await a.page.getByRole('button', { name: 'New issue' }).click();
  const create = a.page.getByRole('dialog');
  await create.getByLabel('Title').fill(ISSUE);
  await create.getByLabel('Assignee').click();
  await a.page.getByRole('option', { name: `Bob ${bob.last}` }).click();
  await create.getByRole('button', { name: 'Create issue' }).click();
  await expect(create).toBeHidden();

  // Steps 9-10: Bob is notified and opens the issue from the bell
  await b.page.goto('/dashboard');
  const bobBell = b.page.getByRole('button', { name: 'Notifications, 1 unread' });
  await expect(bobBell).toBeVisible({ timeout: 40_000 });
  await bobBell.click();
  await b.page
    .getByRole('button', { name: new RegExp(`Unread: Alice ${alice.last} assigned you “${ISSUE}”`) })
    .click();
  await expect(b.page).toHaveURL(/selectedIssue=/);
  const details = b.page.getByRole('dialog');
  await expect(details.getByLabel('Title')).toHaveValue(ISSUE);

  // Step 11: Bob comments
  await details.getByRole('textbox', { name: 'Write a comment' }).fill('Picking this up now');
  await details.getByRole('button', { name: 'Comment' }).click();
  await expect(details.getByText('Picking this up now')).toBeVisible();
  await b.page.keyboard.press('Escape');
  await expect(b.page.getByRole('button', { name: 'Notifications, none unread' })).toBeVisible();

  // Step 13: Bob moves the issue to In Progress on the board
  const card = b.page.locator('div[data-rbd-drag-handle-draggable-id]').filter({ hasText: ISSUE });
  await card.focus();
  await b.page.keyboard.press('Space');
  await b.page.waitForTimeout(250);
  await b.page.keyboard.press('ArrowRight');
  await b.page.waitForTimeout(250);
  await b.page.keyboard.press('Space');

  // Steps 12, 14: Alice is notified about the comment and the status change
  await a.page.goto('/dashboard');
  const aliceBell = a.page.getByRole('button', { name: 'Notifications, 2 unread' });
  await expect(aliceBell).toBeVisible({ timeout: 40_000 });
  await aliceBell.click();
  await expect(
    a.page.getByRole('button', { name: new RegExp(`Unread: Bob ${bob.last} commented on “${ISSUE}”`) })
  ).toBeVisible();
  await expect(
    a.page.getByRole('button', { name: new RegExp(`Unread: Bob ${bob.last} moved “${ISSUE}” to In Progress`) })
  ).toBeVisible();

  // Step 15: mark all as read
  await a.page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(a.page.getByRole('button', { name: 'Notifications, none unread' })).toBeVisible();

  // Step 16: a used invitation link cannot be used again
  const reuse = await browser.newPage();
  await reuse.goto(aliceLink);
  await expect(reuse.getByText("This invitation can't be used")).toBeVisible();
  await expect(reuse.getByText(/already been used/)).toBeVisible();
  await reuse.close();

  // Step 17: non-admins cannot reach admin-only pages or operations
  await b.page.goto('/admin-settings');
  await expect(b.page.getByRole('heading', { name: 'Page Not Found' })).toBeVisible();
  const bobToken = await b.page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('project_hub_token') ?? '""')
  );
  const denied = await request.post(`${API}/organizations/${org.org._id as string}/invitations`, {
    headers: { Authorization: `Bearer ${bobToken as string}` },
    data: { firstName: 'X', lastName: 'Y', email: `x.${stamp}@example.test`, role: 'admin' },
  });
  expect(denied.status()).toBe(403);

  await a.context.close();
  await b.context.close();
});

test('an admin can revoke an invitation and its link stops working', async ({ page, browser, request }) => {
  const email = `revoke.${stamp}@example.test`;
  const registered = await (
    await request.post(`${API}/users/register`, {
      data: { firstName: 'Rex', lastName: 'Admin', email: `rex.${stamp}@example.test`, password: 'admin-pass-123' },
    })
  ).json();
  const headers = { Authorization: `Bearer ${registered.token as string}` };
  const org = await (
    await request.patch(`${API}/users/${registered.user._id as string}/org`, {
      headers,
      data: { org: 'E2E Team Org', position: 'Lead', role: 'admin' },
    })
  ).json();
  // A first project completes the welcome flow
  await request.post(`${API}/projects`, {
    headers,
    data: {
      name: 'Revoke Project',
      description: 'Revoke test',
      category: 'software',
      orgId: org.org._id,
      userId: registered.user._id,
    },
  });
  await signInWithToken(page, registered.token);
  await page.goto('/admin-settings');
  await inviteThroughUi(page, { first: 'Revo', last: 'Ked', email, password: '' });
  const link = await linkFromEmail(email);

  const row = page.getByRole('table', { name: 'Invitations' }).getByRole('row', { name: new RegExp(email) });
  await row.getByRole('button', { name: `Revoke invitation to ${email}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke invitation' }).click();
  await expect(row.getByText('Revoked', { exact: true })).toBeVisible();

  const invitee = await browser.newPage();
  await invitee.goto(link);
  await expect(invitee.getByText(/cancelled by your admin/)).toBeVisible();
  await invitee.close();
});
