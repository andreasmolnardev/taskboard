import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../offline', () => ({ offlineCollection: vi.fn() }));
vi.mock('../calendar-month', () => ({ CalendarMonth: () => null }));

import { entries, lists, type Entry } from '../../data';
import { UpcomingTab, isUpcomingTask } from './upcoming-tab';

const originalEntries = [...entries];
const originalLists = [...lists];

const makeTask = (id: string, title: string, overrides: Partial<Entry> = {}): Entry => ({
  id,
  title,
  description: '',
  date: '',
  containerId: 'list-1',
  list: 'Tasks',
  color: '#123456',
  type: 'task',
  done: false,
  fields: {},
  ...overrides,
});

describe('isUpcomingTask', () => {
  const now = new Date('2026-12-06T12:00:00Z');

  it('includes uncompleted tasks with no start date', () => {
    expect(isUpcomingTask(makeTask('t1', 'No start'), now)).toBe(true);
  });

  it('excludes completed tasks even without a start date', () => {
    expect(isUpcomingTask(makeTask('t2', 'Done', { done: true }), now)).toBe(false);
  });

  it('includes uncompleted tasks whose start date has been reached', () => {
    expect(
      isUpcomingTask(
        makeTask('t3', 'Started UTC', {
          fields: { start_date: '2026-12-06 10:00:00.000Z' },
        }),
        now,
      ),
    ).toBe(true);
    expect(
      isUpcomingTask(
        makeTask('t4', 'Started floating', {
          fields: { start_local: '20261206', time_mode: 'date' },
        }),
        now,
      ),
    ).toBe(true);
  });

  it('excludes uncompleted tasks whose start date is in the future', () => {
    expect(
      isUpcomingTask(
        makeTask('t5', 'Future UTC', {
          fields: { start_date: '2026-12-07T09:00:00.000Z' },
        }),
        now,
      ),
    ).toBe(false);
    expect(
      isUpcomingTask(
        makeTask('t6', 'Future floating', {
          fields: { start_local: '20261207T090000', time_mode: 'floating' },
        }),
        now,
      ),
    ).toBe(false);
  });
});

describe('UpcomingTab', () => {
  afterEach(() => {
    vi.useRealTimers();
    entries.splice(0, entries.length, ...originalEntries);
    lists.splice(0, lists.length, ...originalLists);
  });

  it('displays uncompleted tasks with no start date or reached start date, and hides completed or future-start tasks', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));

    lists.splice(0, lists.length, {
      id: 'list-1',
      name: 'Tasks',
      color: '#123456',
      count: 4,
      description: '',
      kind: 'list',
      archived: false,
    });
    entries.splice(
      0,
      entries.length,
      makeTask('t-undated', 'Undated open task'),
      makeTask('t-started', 'Reached start task', {
        date: '2026-12-08',
        fields: { start_date: '2026-12-06T09:00:00.000Z', due_date: '2026-12-08T00:00:00.000Z' },
      }),
      makeTask('t-future', 'Future start task', {
        date: '2026-12-10',
        fields: { start_date: '2026-12-07T09:00:00.000Z', due_date: '2026-12-10T00:00:00.000Z' },
      }),
      makeTask('t-done', 'Completed task', { done: true, date: '2026-12-06' }),
    );

    const html = renderToStaticMarkup(
      <UpcomingTab onEdit={() => undefined} onChanged={() => undefined} onOpenMonth={() => undefined} />,
    );

    expect(html).toContain('Undated open task');
    expect(html).toContain('Reached start task');
    expect(html).not.toContain('Future start task');
    expect(html).not.toContain('Completed task');
  });
});
