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
  CreateComposer,
  EventCalendarField,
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

describe('CreateComposer', () => {
  it('includes the + Create new option in the event calendar select', () => {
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

    expect(html).toContain('Calendar');
    expect(html).toContain('+ Create new');
    expect(html).toContain('type="datetime-local"');
  });
});
