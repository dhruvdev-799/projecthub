import { expect, Page, test } from '@playwright/test';

import { API, createDemoOrg, signInWithToken } from './helpers';

const columnNames = (page: Page) =>
  page.locator('h2[data-rbd-drag-handle-draggable-id] span[class*="name"]').allTextContents();

const issuesIn = (page: Page, column: string) =>
  page
    .locator('[data-rbd-draggable-context-id]')
    .filter({ has: page.locator(`h2:has-text("${column}")`) })
    .locator('div[data-rbd-drag-handle-draggable-id] p')
    .allTextContents();

/** Keyboard drag supported by react-beautiful-dnd (space, arrows, space). */
const keyboardDrag = async (page: Page, handle: ReturnType<Page['locator']>, key: string, times = 1) => {
  await handle.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(250);
  for (let i = 0; i < times; i += 1) {
    await page.keyboard.press(key);
    await page.waitForTimeout(250);
  }
  await page.keyboard.press('Space');
  await page.waitForTimeout(600);
};

test('issue drag-and-drop and column reordering persist after reload', async ({ page, request }) => {
  const org = await createDemoOrg(request);
  const project = org.projects.find((p) => p.name === 'Explore ProjectHub');
  const issueTitle = project?.columns[0].issues[0].title as string;
  await signInWithToken(page, org.token);
  await page.goto(`/projects/${project?._id as string}`);
  await expect(page.getByText(issueTitle)).toBeVisible();

  // Move the first To Do issue into In Progress
  const card = page.locator('div[data-rbd-drag-handle-draggable-id]').filter({ hasText: issueTitle });
  await keyboardDrag(page, card, 'ArrowRight');
  await expect.poll(() => issuesIn(page, 'In Progress')).toContain(issueTitle);

  // Move the Done column to the front
  const doneHandle = page.locator('h2[aria-label="Done column. Press space to move this column."]');
  await keyboardDrag(page, doneHandle, 'ArrowLeft', 3);
  await expect.poll(() => columnNames(page)).toEqual(['Done', 'To Do', 'In Progress', 'In Review']);

  await page.reload();
  await expect.poll(() => columnNames(page)).toEqual(['Done', 'To Do', 'In Progress', 'In Review']);
  await expect.poll(() => issuesIn(page, 'In Progress')).toContain(issueTitle);
  await expect.poll(() => issuesIn(page, 'To Do')).not.toContain(issueTitle);
});

test('list view sorts by priority, due date and status', async ({ page, request }) => {
  const org = await createDemoOrg(request);
  const project = org.projects.find((p) => p.name === 'ProjectHub Playground');
  const headers = { Authorization: `Bearer ${org.token}` };
  // Give two issues due dates so due-date sorting is meaningful
  const issues = (project?.columns ?? []).flatMap((c) => c.issues);
  const full = await Promise.all(
    issues.slice(0, 2).map(async (issue) =>
      (await request.get(`${API}/issues/${issue._id}?projectId=${project?._id as string}`, { headers })).json()
    )
  );
  const dates = ['2031-05-01T00:00:00.000Z', '2030-01-01T00:00:00.000Z'];
  await Promise.all(
    full.map((issue, i) =>
      request.patch(`${API}/issues/${issue._id as string}`, {
        headers,
        data: {
          title: issue.title,
          type: issue.type,
          priority: issue.priority,
          status: issue.status,
          reporter: issue.reporter,
          assignee: issue.assignee,
          dueDate: dates[i],
          updatedFields: ['dueDate'],
          userId: org.user._id,
        },
      })
    )
  );

  await signInWithToken(page, org.token);
  await page.goto(`/projects/${project?._id as string}?view=list`);
  const table = page.getByRole('table', { name: /Issues in ProjectHub Playground/ });
  await expect(table).toBeVisible();
  const column = (index: number) =>
    table.locator('tbody tr').evaluateAll((rows, i) => rows.map((r) => r.querySelectorAll('td')[i]?.textContent?.trim() ?? ''), index);

  const header = (name: string) => table.getByRole('columnheader', { name: new RegExp(name, 'i') });
  const rank: Record<string, number> = { Low: 0, Medium: 1, High: 2 };

  await header('priority').getByRole('button').click();
  await expect(header('priority')).toHaveAttribute('aria-sort', 'ascending');
  const asc = (await column(2)).map((p) => rank[p]);
  expect(asc).toEqual([...asc].sort((a, b) => a - b));
  await header('priority').getByRole('button').click();
  await expect(header('priority')).toHaveAttribute('aria-sort', 'descending');
  const desc = (await column(2)).map((p) => rank[p]);
  expect(desc).toEqual([...desc].sort((a, b) => b - a));

  await header('due date').getByRole('button').click();
  const due = await column(4);
  expect(due.slice(0, 2)).toEqual(['1 Jan 2030', '1 May 2031']);
  expect(due.slice(2).every((d) => d === 'No due date')).toBe(true);
  await header('due date').getByRole('button').click();
  const dueDesc = await column(4);
  expect(dueDesc.slice(0, 2)).toEqual(['1 May 2031', '1 Jan 2030']);
  expect(dueDesc.slice(2).every((d) => d === 'No due date')).toBe(true);

  await header('status').getByRole('button').click();
  const statuses = await column(1);
  const order = ['To Do', 'In Progress', 'In Review', 'Done'];
  const ranks = statuses.map((s) => order.indexOf(s));
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
});
