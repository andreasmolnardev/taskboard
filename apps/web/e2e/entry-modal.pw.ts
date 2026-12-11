import { expect, test } from '@playwright/test';

test('entry modal renders as centered dialog on desktop and bottom sheet on mobile', async ({
  page,
  context,
}, testInfo) => {
  const owner = 'modaluser0001';
  const list = { id: 'modallist0001', owner, name: 'Tasks', color: '#123456', description: '' };
  const calendar = {
    id: 'modalcal0001',
    owner,
    name: 'Personal',
    color: '#2d6a4f',
    description: '',
  };
  await context.addInitScript(
    ({ owner }) => {
      if (!localStorage.getItem('pocketbase_auth')) {
        const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 86400 }));
        localStorage.setItem(
          'pocketbase_auth',
          JSON.stringify({
            token: `header.${payload}.signature`,
            record: { id: owner, email: 'modal@example.com', collectionName: 'users' },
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
          cursor: 2,
          changes: [
            { collection: 'lists', id: list.id, revision: 1, deleted: false, record: list },
            {
              collection: 'calendars',
              id: calendar.id,
              revision: 2,
              deleted: false,
              record: calendar,
            },
          ],
        },
      });
    } else if (url.pathname === '/api/realtime') {
      await route.abort();
    } else {
      await route.fulfill({ json: [] });
    }
  });

  await page.goto('/');
  const filters = page.getByRole('group', { name: 'Filter upcoming' });
  await filters.getByRole('button', { name: 'Events' }).click();
  await expect(page.getByText('No upcoming events')).toBeVisible();
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(filters.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'New entry', exact: true }).click();
  const modal = page.locator('.composer.create-modal');
  await expect(modal).toBeVisible();

  const isMobile = testInfo.project.name.includes('mobile');
  const viewport = page.viewportSize()!;

  for (const tabName of ['Task', 'Event'] as const) {
    await page.getByRole('tab', { name: tabName }).click();
    if (tabName === 'Event') {
      const primaryFields = modal.locator('.event-primary-fields');
      await expect(modal.getByRole('combobox', { name: 'Calendar' })).toBeVisible();
      await expect(modal.getByRole('combobox', { name: 'Calendar' })).toHaveValue(calendar.id);
      await expect(primaryFields.getByLabel('Start', { exact: true })).toBeVisible();
      await expect(primaryFields.getByLabel('End', { exact: true })).toBeVisible();
    }
    const box = await modal.boundingBox();
    expect(box).not.toBeNull();
    const radius = await modal.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        topLeft: style.borderTopLeftRadius,
        bottomLeft: style.borderBottomLeftRadius,
      };
    });

    if (isMobile) {
      expect(box!.width).toBe(viewport.width);
      expect(Math.round(box!.y + box!.height)).toBe(viewport.height);
      expect(radius.topLeft).toBe('16px');
      expect(radius.bottomLeft).toBe('0px');
    } else {
      const centerX = box!.x + box!.width / 2;
      const centerY = box!.y + box!.height / 2;
      expect(Math.abs(centerX - viewport.width / 2)).toBeLessThan(2);
      expect(Math.abs(centerY - viewport.height / 2)).toBeLessThan(2);
      expect(box!.height).toBeLessThan(viewport.height);
      expect(radius.topLeft).toBe('14px');
      expect(radius.bottomLeft).toBe('14px');
    }
  }
});

test('clicking a calendar day opens new event modal for that day at 12:00 AM', async ({
  page,
  context,
}) => {
  const owner = 'caldayuser0001';
  const calendar = {
    id: 'caldaycal0001',
    owner,
    name: 'Personal',
    color: '#2d6a4f',
    description: '',
  };
  await context.addInitScript(
    ({ owner }) => {
      if (!localStorage.getItem('pocketbase_auth')) {
        const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 86400 }));
        localStorage.setItem(
          'pocketbase_auth',
          JSON.stringify({
            token: `header.${payload}.signature`,
            record: { id: owner, email: 'calday@example.com', collectionName: 'users' },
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
          cursor: 1,
          changes: [
            {
              collection: 'calendars',
              id: calendar.id,
              revision: 1,
              deleted: false,
              record: calendar,
            },
          ],
        },
      });
    } else if (url.pathname === '/api/realtime') {
      await route.abort();
    } else {
      await route.fulfill({ json: [] });
    }
  });

  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), 15);
  const label = target.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const dateKey = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-15`;

  await page.goto('/');
  await page.getByRole('button', { name: 'Calendar', exact: true }).click();
  await page.getByRole('button', { name: `Create entry on ${label}` }).click();

  const modal = page.locator('.composer.create-modal');
  await expect(modal).toBeVisible();
  await expect(modal.getByRole('tab', { name: 'Event' })).toHaveAttribute('aria-selected', 'true');

  const primaryFields = modal.locator('.event-primary-fields');
  await expect(primaryFields.getByLabel('Start', { exact: true })).toHaveValue(`${dateKey}T00:00`);
  await expect(primaryFields.getByLabel('End', { exact: true })).toHaveValue(`${dateKey}T01:00`);
});
