import { APIRequestContext, expect, test } from '@playwright/test';

import { API, signInWithToken } from './helpers';

const register = async (request: APIRequestContext, firstName: string) => {
  const email = `${firstName.toLowerCase()}.${Date.now()}@example.test`;
  const res = await request.post(`${API}/users/register`, {
    data: { firstName, lastName: 'Tester', email, password: 'user-pass-123' },
  });
  const data = await res.json();
  return { email, token: data.token as string, id: data.user._id as string };
};

test('an admin manages organization and project members', async ({ page, request }) => {
  // A real (non-demo) admin with an organization and a project
  const admin = await register(request, 'Admin');
  const auth = { Authorization: `Bearer ${admin.token}` };
  const org = await (
    await request.patch(`${API}/users/${admin.id}/org`, {
      headers: auth,
      data: { org: 'E2E Org', position: 'Lead', role: 'admin' },
    })
  ).json();
  await request.post(`${API}/projects`, {
    headers: auth,
    data: {
      name: 'Team Project',
      description: 'For member tests',
      category: 'software',
      orgId: org.org._id,
      userId: admin.id,
    },
  });
  // Someone who has registered but is not in an organization yet
  const colleague = await register(request, 'Colleague');

  await signInWithToken(page, admin.token);
  await page.goto('/admin-settings');
  await expect(page.getByRole('heading', { name: 'Admin Settings' })).toBeVisible();

  // Add the existing account to the organization
  await page.getByRole('button', { name: 'Add existing account' }).click();
  const addDialog = page.getByRole('dialog');
  await addDialog.getByLabel('Email').fill(colleague.email);
  await addDialog.getByLabel('Position').fill('QA Engineer');
  await addDialog.locator('button[type="submit"]').click();
  await expect(addDialog).toBeHidden();
  const row = page.getByRole('row', { name: /Colleague Tester/ });
  await expect(row).toBeVisible();
  await expect(row.getByText('QA Engineer')).toBeVisible();

  // Change their role
  await row.getByRole('button', { name: /Actions for Colleague Tester/ }).click();
  await page.getByRole('menuitem', { name: 'Edit role and position' }).click();
  const editDialog = page.getByRole('dialog');
  await editDialog.locator('input.mantine-Input-input').first().click();
  await page.getByRole('option', { name: 'Project Manager' }).click();
  await editDialog.getByRole('button', { name: 'Update' }).click();
  await expect(editDialog).toBeHidden();
  await expect(row.getByText('project manager')).toBeVisible();

  // Add them to the project
  await page.goto('/project-management');
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Manage Members' }).click();
  const membersDialog = page.getByRole('dialog');
  // Focus the member search through its label and pick the colleague
  await membersDialog.getByText('Project members', { exact: true }).click();
  await page.keyboard.type('Colleague');
  await page.getByRole('option', { name: /Colleague Tester/ }).click();
  await membersDialog.getByRole('button', { name: 'Save members' }).click();
  await expect(membersDialog).toBeHidden();
  await expect(page.getByText('Project members updated')).toBeVisible();

  const colleagueProjects = await (
    await request.get(`${API}/org/${org.org._id as string}/projects?userId=${colleague.id}`, {
      headers: { Authorization: `Bearer ${colleague.token}` },
    })
  ).json();
  expect(colleagueProjects.projects.map((p: { name: string }) => p.name)).toEqual(['Team Project']);

  // Remove them from the organization
  await page.goto('/admin-settings');
  await page.getByRole('row', { name: /Colleague Tester/ }).getByRole('button', { name: /Actions for/ }).click();
  await page.getByRole('menuitem', { name: 'Remove member' }).click();
  const removeDialog = page.getByRole('dialog');
  await expect(removeDialog.getByText('Remove Colleague Tester?')).toBeVisible();
  await removeDialog.getByRole('button', { name: 'Remove member' }).click();
  await expect(removeDialog).toBeHidden();
  await expect(page.getByRole('row', { name: /Colleague Tester/ })).toHaveCount(0);
});

test('members cannot open admin-only pages', async ({ page, request }) => {
  const res = await request.post(`${API}/users/demo`);
  const demo = await res.json();
  const headers = { Authorization: `Bearer ${demo.token as string}` };
  const org = await (await request.get(`${API}/organizations/${demo.user.org._id as string}`, { headers })).json();
  const memberUser = org.members.find((m: { role: string }) => m.role === 'member');
  // The demo admin makes a session for the member through normal login
  const login = await request.post(`${API}/users/login`, {
    data: { email: memberUser.email, password: process.env.E2E_DEMO_PASSWORD || 'e2e-demo-password' },
  });
  await signInWithToken(page, (await login.json()).token);

  await page.goto('/dashboard');
  await expect(page.getByRole('link', { name: /Admin Settings/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Project Management/ })).toHaveCount(0);
  await page.goto('/admin-settings');
  await expect(page.getByRole('heading', { name: 'Admin Settings' })).toHaveCount(0);
});
