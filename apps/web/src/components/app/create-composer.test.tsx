import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../api/client', () => ({
  apiFetch: vi.fn(),
}));
vi.mock('../../api/pocketbase', () => ({
  pb: { authStore: { token: '', record: null } },
}));
vi.mock('../../offline', () => ({
  offlineCollection: vi.fn(),
  offlineRecurrence: vi.fn(),
  waitForOfflineRecord: vi.fn(),
}));

import {
  CREATE_NEW_CALENDAR_VALUE,
  CREATE_NEW_LIST_VALUE,
  CreateComposer,
  EventCalendarField,
  TaskListField,
} from './create-composer';

describe('EventCalendarField', () => {
  const calendars = [
    { id: 'cal-1', name: 'Work' },
    { id: 'cal-2', name: 'Personal' },
  ];

  it('renders existing calendars and + Create new without showing the name input', () => {
    const html = renderToStaticMarkup(
      <EventCalendarField
        calendars={calendars}
        value="cal-1"
        newCalendarName=""
        onChange={vi.fn()}
        onNewCalendarNameChange={vi.fn()}
      />,
    );

    expect(html).toContain('Work');
    expect(html).toContain('Personal');
    expect(html).toContain(`value="${CREATE_NEW_CALENDAR_VALUE}"`);
    expect(html).toContain('+ Create new');
    expect(html).not.toContain('New calendar name');
  });

  it('shows the new calendar name input when + Create new is selected', () => {
    const html = renderToStaticMarkup(
      <EventCalendarField
        calendars={calendars}
        value={CREATE_NEW_CALENDAR_VALUE}
        newCalendarName="Holidays"
        onChange={vi.fn()}
        onNewCalendarNameChange={vi.fn()}
      />,
    );

    expect(html).toContain('New calendar name');
    expect(html).toContain('value="Holidays"');
  });
});

describe('TaskListField', () => {
  const taskLists = [
    { id: 'list-1', name: 'Tasks' },
    { id: 'list-2', name: 'Groceries' },
  ];

  it('renders existing lists and + Create new without showing the name input', () => {
    const html = renderToStaticMarkup(
      <TaskListField
        lists={taskLists}
        value="list-1"
        newListName=""
        onChange={vi.fn()}
        onNewListNameChange={vi.fn()}
      />,
    );

    expect(html).toContain('Tasks');
    expect(html).toContain('Groceries');
    expect(html).toContain(`value="${CREATE_NEW_LIST_VALUE}"`);
    expect(html).toContain('+ Create new');
    expect(html).not.toContain('New list name');
  });

  it('shows the new list name input when + Create new is selected', () => {
    const html = renderToStaticMarkup(
      <TaskListField
        lists={taskLists}
        value={CREATE_NEW_LIST_VALUE}
        newListName="Errands"
        onChange={vi.fn()}
        onNewListNameChange={vi.fn()}
      />,
    );

    expect(html).toContain('New list name');
    expect(html).toContain('value="Errands"');
  });
});

describe('CreateComposer', () => {
  it('renders the task list select inline in the title row with + Create new', () => {
    const html = renderToStaticMarkup(
      <CreateComposer
        open
        listOnly={false}
        taskEventOnly={false}
        type="task"
        color="#3b6ea8"
        onTypeChange={vi.fn()}
        onClose={vi.fn()}
        onCreated={vi.fn()}
      />,
    );

    expect(html).toContain('composer-title-row');
    expect(html).toContain('composer-title-select');
    expect(html).toContain('aria-label="List"');
    expect(html).toContain('+ Create new');
  });

  it('renders the event calendar select in the title row and All day directly under datetime inputs', () => {
    const html = renderToStaticMarkup(
      <CreateComposer
        open
        listOnly={false}
        taskEventOnly={false}
        type="event"
        color="#3b6ea8"
        onTypeChange={vi.fn()}
        onClose={vi.fn()}
        onCreated={vi.fn()}
      />,
    );

    expect(html).toContain('composer-title-row');
    expect(html).toContain('composer-title-select');
    expect(html).toContain('aria-label="Calendar"');
    expect(html).toContain('+ Create new');
    expect(html).toContain('type="datetime-local"');
    expect(html).toContain('event-all-day-field');
    expect(html.indexOf('event-all-day-field')).toBeGreaterThan(html.indexOf('End'));
    expect(html.indexOf('event-all-day-field')).toBeLessThan(html.indexOf('Advanced options'));
  });

  it.each(['list', 'calendar'] as const)(
    'renders %s creation form items as single-column rows with suggested palette and custom color option',
    (kind) => {
      const html = renderToStaticMarkup(
        <CreateComposer
          open
          listOnly={kind === 'list'}
          taskEventOnly={false}
          type={kind}
          color="#3b6ea8"
          onTypeChange={vi.fn()}
          onClose={vi.fn()}
          onCreated={vi.fn()}
        />,
      );

      expect(html).not.toContain('md:grid-cols-2');
      expect(html).toContain('grid gap-5');
      expect(html).toContain('accent-picker accent-picker-start');
      for (const label of ['Teal', 'Blue', 'Purple', 'Orange', 'Rose']) {
        expect(html).toContain(`aria-label="${label}"`);
      }
      expect(html).toContain('aria-label="Choose a custom color"');
      expect(html).toContain('type="color"');
      expect(html.match(/>Color</g)?.length).toBe(1);
    },
  );

  it('pre-fills title and list when initialTitle and initialListId are provided', async () => {
    const { lists } = await import('../../data');
    const originalLists = [...lists];
    lists.splice(
      0,
      lists.length,
      {
        id: 'list-1',
        name: 'Tasks',
        color: '#3b6ea8',
        count: 0,
        description: '',
        kind: 'list',
        archived: false,
      },
      {
        id: 'list-2',
        name: 'Groceries',
        color: '#3b6ea8',
        count: 0,
        description: '',
        kind: 'list',
        archived: false,
      },
    );
    try {
      const html = renderToStaticMarkup(
        <CreateComposer
          open
          listOnly={false}
          taskEventOnly
          type="task"
          color="#3b6ea8"
          initialTitle="Buy milk"
          initialListId="list-2"
          onTypeChange={vi.fn()}
          onClose={vi.fn()}
          onCreated={vi.fn()}
        />,
      );

      expect(html).toContain('value="Buy milk"');
      expect(html).toContain('<option value="list-2" selected="">Groceries</option>');
    } finally {
      lists.splice(0, lists.length, ...originalLists);
    }
  });
});
