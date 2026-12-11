import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/pocketbase', () => ({ pb: { authStore: { record: null } } }));
vi.mock('../entry-row', () => ({ EntryRow: () => null }));
vi.mock('../../offline', () => ({ offlineCollection: vi.fn() }));

import { lists } from '../../data';
import { ListsTab } from './lists-tab';

const originalLists = [...lists];

describe('ListsTab', () => {
  afterEach(() => {
    lists.splice(0, lists.length, ...originalLists);
  });

  it('offers task lists but excludes calendars from the list picker', () => {
    lists.splice(
      0,
      lists.length,
      {
        id: 'tasks',
        name: 'Work tasks',
        color: '#123456',
        count: 2,
        description: 'Things to do',
        kind: 'list',
        archived: false,
      },
      {
        id: 'events',
        name: 'Work calendar',
        color: '#654321',
        count: 3,
        description: 'Places to be',
        kind: 'calendar',
        archived: false,
      },
      {
        id: 'old-tasks',
        name: 'Archived tasks',
        color: '#7657a8',
        count: 1,
        description: 'Old tasks',
        kind: 'list',
        archived: true,
      },
    );

    const errors = vi.spyOn(console, 'error');
    const html = renderToStaticMarkup(
      <ListsTab onAdd={() => undefined} onEdit={() => undefined} onChanged={() => undefined} />,
    );

    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(html).toContain('Work tasks');
    expect(html).toContain('Show every task</small></span><em>2</em>');
    expect(html).toContain('Things to do');
    expect(html).not.toContain('Work calendar');
    expect(html).not.toContain('Places to be');
    expect(html).not.toContain('Archived tasks');
    expect(html).not.toContain('aria-label="New task title"');
  });

  it('renders the inline add-task row on All lists when a valid default list is configured', () => {
    const storage = new Map<string, string>([['taskboard-default-list-anonymous', 'tasks']]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    });
    lists.splice(0, lists.length, {
      id: 'tasks',
      name: 'Work tasks',
      color: '#123456',
      count: 0,
      description: 'Things to do',
      kind: 'list',
      archived: false,
    });

    try {
      const html = renderToStaticMarkup(
        <ListsTab onAdd={() => undefined} onEdit={() => undefined} onChanged={() => undefined} />,
      );

      expect(html).toContain('aria-label="New task title"');
      expect(html).toContain('aria-label="Open full task form"');
      expect(html).toContain('aria-label="Add task"');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
