import { expect, test } from '@playwright/test';

test('inline task adding in lists, expand to modal, and default list setting', async ({
  page,
  context,
}) => {
  const owner = 'inlineuser0001';
  const workList = {
    id: 'inlinelist0001',
    owner,
    name: 'Work',
    color: '#2d6a4f',
    description: 'Project deliverables',
  };
  const personalList = {
    id: 'inlinelist0002',
    owner,
    name: 'Personal',
    color: '#3b6ea8',
    description: 'Errands and notes',
  };
  const existingTask = {
    id: 'inlinetask0001',
    owner,
    list: workList.id,
    title: 'Review quarterly roadmap',
    description: '',
    completed: false,
    status: 'NEEDS-ACTION',
  };
  const doneTask = {
    id: 'inlinetask0002',
    owner,
    list: workList.id,
    title: 'Send kickoff notes',
    description: '',
    completed: true,
    status: 'COMPLETED',
  };

  await context.addInitScript(
    ({ owner }) => {
      if (!localStorage.getItem('pocketbase_auth')) {
        const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 86400 }));
        localStorage.setItem(
          'pocketbase_auth',
          JSON.stringify({
            token: `header.${payload}.signature`,
            record: { id: owner, email: 'inline@example.com', collectionName: 'users' },
          }),
        );
      }
    },
    { owner },
  );

  await context.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/sync/pull') {
      await route.fulfill({
        json: {
          cursor: 4,
          changes: [
            { collection: 'lists', id: workList.id, revision: 1, deleted: false, record: workList },
            {
              collection: 'lists',
              id: personalList.id,
              revision: 2,
              deleted: false,
              record: personalList,
            },
            {
              collection: 'todos',
              id: existingTask.id,
              revision: 3,
              deleted: false,
              record: existingTask,
            },
            {
              collection: 'todos',
              id: doneTask.id,
              revision: 4,
              deleted: false,
              record: doneTask,
            },
          ],
        },
      });
      return;
    }
    if (url.pathname === '/api/realtime') {
      await route.abort();
      return;
    }
    if (url.pathname === '/api/sync/push') {
      await route.fulfill({ json: { results: [] } });
      return;
    }
    await route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Lists', exact: true }).click();

  // On All lists with no default list configured, inline add row is hidden
  await expect(page.getByRole('button', { name: /Work/ })).toBeVisible();
  await expect(page.getByLabel('New task title')).toHaveCount(0);

  // Select the Work list -> inline add row appears as first active item below Completed toggle
  await page.getByRole('button', { name: /Work/ }).click();
  const inlineInput = page.getByLabel('New task title');
  await expect(inlineInput).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open full task form' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add task' })).toBeVisible();

  const screenshotDir = process.env.TASKBOARD_SCREENSHOT_DIR;
  if (screenshotDir) {
    await page.screenshot({ path: `${screenshotDir}/01-lists-inline-add.png` });
  }

  // Add a task inline with Enter
  await inlineInput.fill('Prepare sprint demo');
  await inlineInput.press('Enter');
  await expect(inlineInput).toHaveValue('');
  await expect(page.getByText('Prepare sprint demo')).toBeVisible();

  // Type a draft and click Expand -> opens full modal with title and list pre-filled
  await inlineInput.fill('Draft Q3 budget');
  await page.getByRole('button', { name: 'Open full task form' }).click();
  const modalTitle = page.locator('.composer-title');
  await expect(modalTitle).toBeVisible();
  await expect(modalTitle).toHaveValue('Draft Q3 budget');
  await expect(page.locator('.composer-title-select')).toHaveValue(workList.id);

  if (screenshotDir) {
    await page.screenshot({ path: `${screenshotDir}/02-expanded-task-modal.png` });
  }

  // Close modal, go to Settings -> set Default list -> verify All lists shows inline add row
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: /Calendar/i }).click();
  const defaultListSelect = page.getByLabel('Default list');
  await expect(defaultListSelect).toBeVisible();
  await defaultListSelect.selectOption(personalList.id);

  if (screenshotDir) {
    await page.screenshot({ path: `${screenshotDir}/03-settings-default-list.png` });
  }

  await page.getByRole('button', { name: 'Lists', exact: true }).click();
  await expect(page.getByLabel('New task title')).toBeVisible();
});
