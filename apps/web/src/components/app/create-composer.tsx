import { offlineCollection, offlineRecurrence, waitForOfflineRecord } from '../../offline';
import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { apiFetch } from '../../api/client';
import { pb } from '../../api/pocketbase';
import { entries, getActiveContainers, lists, type Entry } from '../../data';
import { CreateFields } from '../create-fields';
import { ResourceForm } from '../../lib/slopstack';
import { calendarResource, listResource } from '../../resources/taskboard';
import { taskboardColorField } from '../../application';
import { addOneHourLocal, localToRecord, recordToLocal } from './create-composer.helpers';

type Props = {
  open: boolean;
  listOnly: boolean;
  taskEventOnly: boolean;
  type: string;
  color: string;
  editing?: Entry | null;
  initialDate?: string | null;
  initialTitle?: string | null;
  initialListId?: string | null;
  onTypeChange: (type: string) => void;
  onClose: () => void;
  onCreated: () => void;
  onOpenTask?: (taskId: string) => void;
};
type Form = Record<string, unknown>;
type ChecklistItem = { id: string; title: string; completed: boolean };
type ReminderRecord = { id: string; at: string; offsetMinutes: number; status: string };

function parseChecklist(value: unknown): ChecklistItem[] {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ChecklistItem =>
      item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.completed === 'boolean',
    );
  } catch {
    return [];
  }
}

function repeatFromRule(value: unknown) {
  const rule = String(value ?? '').toUpperCase();
  if (!rule) return 'none';
  if (rule.includes('FREQ=DAILY') && rule.includes('BYDAY=MO,TU,WE,TH,FR')) return 'weekdays';
  if (rule.includes('FREQ=DAILY')) return 'daily';
  if (rule.includes('FREQ=WEEKLY')) return 'weekly';
  if (rule.includes('FREQ=MONTHLY')) return 'monthly';
  if (rule.includes('FREQ=YEARLY')) return 'yearly';
  return 'custom';
}

function repeatRule(value: string, original: unknown) {
  switch (value) {
    case 'daily':
      return 'FREQ=DAILY';
    case 'weekdays':
      return 'FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR';
    case 'weekly':
      return 'FREQ=WEEKLY';
    case 'monthly':
      return 'FREQ=MONTHLY';
    case 'yearly':
      return 'FREQ=YEARLY';
    case 'custom':
      return String(original ?? '');
    default:
      return '';
  }
}

function reminderLabel(minutes: number) {
  if (minutes === 0) return 'At start';
  const absolute = Math.abs(minutes);
  const unit = absolute % 10080 === 0 ? 'week' : absolute % 1440 === 0 ? 'day' : absolute % 60 === 0 ? 'hour' : 'minute';
  const amount = unit === 'week' ? absolute / 10080 : unit === 'day' ? absolute / 1440 : unit === 'hour' ? absolute / 60 : absolute;
  return `${amount} ${unit}${amount === 1 ? '' : 's'} ${minutes < 0 ? 'before' : 'after'}`;
}

function ChecklistEditor({
  items,
  onChange,
}: {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const addItem = () => {
    const title = draft.trim();
    if (!title) return;
    onChange([...items, { id: crypto.randomUUID(), title, completed: false }]);
    setDraft('');
  };
  return (
    <section className="checklist-editor" aria-label="Task checklist">
      <strong>Checklist</strong>
      {items.map((item, index) => (
        <div className="checklist-editor-row" key={item.id}>
          <input
            type="checkbox"
            checked={item.completed}
            aria-label={`Complete ${item.title}`}
            onChange={(event) => onChange(items.map((current) => current.id === item.id ? { ...current, completed: event.target.checked } : current))}
          />
          <input
            aria-label={`Checklist item ${index + 1}`}
            value={item.title}
            ref={(node) => { inputs.current[item.id] = node; }}
            onChange={(event) => onChange(items.map((current) => current.id === item.id ? { ...current, title: event.target.value } : current))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                const id = crypto.randomUUID();
                const next = [...items];
                next.splice(index + 1, 0, { id, title: '', completed: false });
                onChange(next);
                requestAnimationFrame(() => inputs.current[id]?.focus());
              } else if (event.key === 'Backspace' && !item.title) {
                event.preventDefault();
                onChange(items.filter((current) => current.id !== item.id));
                requestAnimationFrame(() => index > 0 ? inputs.current[items[index - 1].id]?.focus() : inputs.current.draft?.focus());
              }
            }}
          />
          <button type="button" aria-label={`Move ${item.title} up`} disabled={index === 0} onClick={() => {
            const next = [...items];
            [next[index - 1], next[index]] = [next[index], next[index - 1]];
            onChange(next);
          }}>↑</button>
          <button type="button" aria-label={`Move ${item.title} down`} disabled={index === items.length - 1} onClick={() => {
            const next = [...items];
            [next[index], next[index + 1]] = [next[index + 1], next[index]];
            onChange(next);
          }}>↓</button>
          <button type="button" aria-label={`Delete ${item.title}`} onClick={() => onChange(items.filter((current) => current.id !== item.id))}>×</button>
        </div>
      ))}
      <div className="checklist-editor-row">
        <input ref={(node) => { inputs.current.draft = node; }} aria-label="New checklist item" placeholder="Add checklist item" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addItem(); } }} />
        <button type="button" onClick={addItem}>Add</button>
      </div>
      {items.length > 0 && <small>{items.filter((item) => item.completed).length} of {items.length} complete</small>}
    </section>
  );
}

const textFields = (type: string) =>
  type === 'task'
    ? [
        ['status', 'Status (NEEDS-ACTION, IN-PROCESS, COMPLETED, CANCELLED)'],
        ['priority', 'Priority (0–9)'],
        ['percent_complete', 'Percent complete'],
        ['duration', 'Duration'],
        ['categories', 'Categories'],
        ['exdate', 'Excluded dates'],
        ['organizer', 'Organizer'],
        ['attendees', 'Attendees'],
        ['url', 'URL'],
        ['class', 'Visibility (PUBLIC, PRIVATE, CONFIDENTIAL)'],
        ['geo', 'Coordinates'],
      ]
    : [
        ['status', 'Status (TENTATIVE, CONFIRMED, CANCELLED)'],
        ['location', 'Location'],
        ['duration', 'Duration'],
        ['categories', 'Categories'],
        ['exdate', 'Excluded dates'],
        ['organizer', 'Organizer'],
        ['attendees', 'Attendees'],
        ['url', 'URL'],
        ['class', 'Visibility (PUBLIC, PRIVATE, CONFIDENTIAL)'],
        ['geo', 'Coordinates'],
      ];

export const CREATE_NEW_CALENDAR_VALUE = '__create_new__';
export const CREATE_NEW_LIST_VALUE = '__create_new__';

export function TaskListField({
  lists: taskLists,
  value,
  newListName,
  onChange,
  onNewListNameChange,
}: {
  lists: { id: string; name: string }[];
  value: string;
  newListName: string;
  onChange: (value: string) => void;
  onNewListNameChange: (value: string) => void;
}) {
  const creatingNew = value === CREATE_NEW_LIST_VALUE;
  return (
    <>
      <label className="event-calendar-field">
        List
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          {taskLists.map((list) => (
            <option key={list.id} value={list.id}>
              {list.name}
            </option>
          ))}
          <option value={CREATE_NEW_LIST_VALUE}>+ Create new</option>
        </select>
      </label>
      {creatingNew && (
        <label className="event-calendar-field">
          New list name
          <input
            type="text"
            value={newListName}
            placeholder="List name"
            onChange={(event) => onNewListNameChange(event.target.value)}
          />
        </label>
      )}
    </>
  );
}

export function EventCalendarField({
  calendars,
  value,
  newCalendarName,
  onChange,
  onNewCalendarNameChange,
}: {
  calendars: { id: string; name: string }[];
  value: string;
  newCalendarName: string;
  onChange: (value: string) => void;
  onNewCalendarNameChange: (value: string) => void;
}) {
  const creatingNew = value === CREATE_NEW_CALENDAR_VALUE;
  return (
    <>
      <label className="event-calendar-field">
        Calendar
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          {calendars.map((calendar) => (
            <option key={calendar.id} value={calendar.id}>
              {calendar.name}
            </option>
          ))}
          <option value={CREATE_NEW_CALENDAR_VALUE}>+ Create new</option>
        </select>
      </label>
      {creatingNew && (
        <label className="event-calendar-field">
          New calendar name
          <input
            type="text"
            value={newCalendarName}
            placeholder="Calendar name"
            onChange={(event) => onNewCalendarNameChange(event.target.value)}
          />
        </label>
      )}
    </>
  );
}

export function CreateComposer({
  open,
  listOnly,
  taskEventOnly,
  type,
  color,
  editing,
  initialDate,
  initialTitle,
  initialListId,
  onTypeChange,
  onClose,
  onCreated,
  onOpenTask,
}: Props) {
  const [form, setForm] = useState<Form>(() => {
    if (!open || editing || type !== 'task') return {};
    const validInitialListId = getActiveContainers(lists).some(
      (item) => item.kind === 'list' && item.id === initialListId,
    )
      ? initialListId
      : undefined;
    return {
      ...(initialTitle ? { title: initialTitle } : {}),
      ...(validInitialListId ? { list: validInitialListId } : {}),
    };
  });
  const [closing, setClosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newCalendarName, setNewCalendarName] = useState('');
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [reminderOffsets, setReminderOffsets] = useState<number[]>([]);
  const [reminderChoice, setReminderChoice] = useState(-15);
  const savingRef = useRef(false);
  const savedRecordId = useRef('');
  const manualEndRef = useRef(false);
  const set = (key: string, value: string | boolean) =>
    setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    if (!open) return;
    savedRecordId.current = '';
    setClosing(false);
    setNewListName('');
    setNewCalendarName('');
    const fields = (editing?.fields ?? {}) as Form;
    manualEndRef.current = Boolean(fields.end_local || fields.end_date);
    const entryType = editing?.type ?? type;
    const defaultList = getActiveContainers(lists).find((container) => container.kind === 'list');
    const defaultCalendar = getActiveContainers(lists).find(
      (container) => container.kind === 'calendar',
    );
    const defaultStartLocal = !editing && initialDate ? `${initialDate}T00:00` : '';
    const defaultEndLocal = defaultStartLocal ? addOneHourLocal(defaultStartLocal) : '';
    setForm({
      title: editing?.title ?? (type === 'task' ? initialTitle ?? '' : ''),
      description: editing?.description ?? '',
      checklist: JSON.stringify(fields.checklist ?? []),
      ...(defaultStartLocal ? { start_local: defaultStartLocal, end_local: defaultEndLocal } : {}),
      ...fields,
      repeat: fields.repeat ?? repeatFromRule(fields.rrule),
      recurrence_scope: editing?.masterId ? 'occurrence' : 'series',
      list:
        fields.list ??
        (entryType === 'task' ? editing?.containerId : undefined) ??
        (!editing && type === 'task' && getActiveContainers(lists).some((item) => item.kind === 'list' && item.id === initialListId) ? initialListId : undefined) ??
        defaultList?.id ??
        CREATE_NEW_LIST_VALUE,
      calendar:
        fields.calendar ??
        (entryType === 'event' ? editing?.containerId : undefined) ??
        defaultCalendar?.id ??
        CREATE_NEW_CALENDAR_VALUE,
      all_day: fields.all_day ?? false,
    });
    setReminders([]);
    setReminderOffsets([]);
    const reminderTarget = editing?.masterId ?? editing?.id;
    if (reminderTarget && (entryType === 'task' || entryType === 'event') && navigator.onLine) {
      void apiFetch(`/api/reminders?targetKind=${entryType}&targetId=${encodeURIComponent(reminderTarget)}`, {
        headers: { Authorization: `Bearer ${pb.authStore.token}` },
      }).then(async (response) => {
        if (!response.ok) throw new Error();
        return (await response.json()) as ReminderRecord[];
      }).then((records) => {
        setReminders(records);
        setReminderOffsets(records.map((item) => item.offsetMinutes));
      }).catch(() => set('error', 'Could not load reminders for this entry.'));
    }
  }, [editing, initialDate, initialTitle, initialListId, open]);
  if (!open && !closing) return null;
  const tabs = listOnly
    ? ['list', 'calendar']
    : taskEventOnly
      ? ['task', 'event']
      : ['task', 'event', 'list', 'calendar'];
  const tabIndex = tabs.indexOf(type);
  const close = () => {
    if (closing) return;
    setClosing(true);
  };
  const finishClose = (event: React.AnimationEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && closing) {
      setClosing(false);
      onClose();
    }
  };
  const saveContainer = async (values: Record<string, unknown>) => {
    const owner = pb.authStore.record?.id;
    if (!owner) throw new Error('Sign in before creating a list or calendar.');
    const collection = type === 'calendar' ? 'calendars' : 'lists';
    await offlineCollection(collection).create({
      owner,
      name: String(values.name).trim(),
      description: String(values.description ?? ''),
      color: String(values.color),
    });
    onCreated();
    close();
  };

  const save = async () => {
    if (savingRef.current) return;
    if (!String(form.title ?? '').trim()) return;
    if (!navigator.onLine && reminderOffsets.length > 0) {
      set('error', 'Reminders need a connection. Clear the reminder to save this entry offline.');
      return;
    }
    const creatingNewList = type === 'task' && form.list === CREATE_NEW_LIST_VALUE;
    const trimmedListName = newListName.trim();
    if (creatingNewList && !trimmedListName) {
      set('error', 'Enter a name for the new list.');
      return;
    }
    const creatingNewCalendar =
      type === 'event' && form.calendar === CREATE_NEW_CALENDAR_VALUE;
    const trimmedCalendarName = newCalendarName.trim();
    if (creatingNewCalendar && !trimmedCalendarName) {
      set('error', 'Enter a name for the new calendar.');
      return;
    }
    const owner = pb.authStore.record?.id;
    if (creatingNewList && !owner) {
      set('error', 'Sign in before creating a list.');
      return;
    }
    if (creatingNewCalendar && !owner) {
      set('error', 'Sign in before creating a calendar.');
      return;
    }
    if (type === 'task' && !creatingNewList && !String(form.list ?? '').trim()) {
      set('error', 'Select or create a list.');
      return;
    }
    const now = new Date().toISOString();
    const collection =
      type === 'task'
        ? 'todos'
        : type === 'event'
          ? 'events'
          : type === 'calendar'
            ? 'calendars'
            : 'lists';
    const entryForm = { ...form };
    delete entryForm.reminder_minutes;
    delete entryForm.error;
    delete entryForm.recurrence_scope;
    delete entryForm.recurrence_id;
    delete entryForm.repeat;
    if (type === 'task') {
      entryForm.checklist = parseChecklist(form.checklist);
      delete entryForm.calendar;
      delete entryForm.all_day;
    } else if (type === 'event') {
      delete entryForm.list;
      delete entryForm.checklist;
    }
    const allDay = type === 'event' && Boolean(form.all_day);
    const startInput = String(form.start_local ?? form.start_date ?? '').trim();
    const endInput = String(form.end_local ?? form.end_date ?? '').trim();
    const dueInput = String(form.due_local ?? form.due_date ?? '').trim();
    const start = localToRecord(startInput, allDay);
    const end = localToRecord(endInput, allDay);
    const due = localToRecord(dueInput, false);
    if (
      (type === 'event' && startInput && !start.index) ||
      (type === 'task' && dueInput && !due.index)
    ) {
      set('error', 'Enter a valid date and time.');
      return;
    }
    if (type === 'event' && endInput && !end.index) {
      set('error', 'Enter a valid end date and time.');
      return;
    }
    if (type === 'event' && start.index && end.index && end.index <= start.index) {
      set('error', 'End must be after start.');
      return;
    }
    if (reminderOffsets.length > 0 && ((type === 'task' && !due.index) || (type === 'event' && !start.index))) {
      set('error', 'Set a due or start date before adding reminders.');
      return;
    }
    const values =
      type === 'list' || type === 'calendar'
        ? {
            owner,
            name: String(form.title).trim(),
            description: String(form.description ?? ''),
            color,
          }
        : {
            ...entryForm,
            rrule: repeatRule(String(form.repeat ?? 'none'), form.rrule),
            owner,
            title: String(form.title).trim(),
            description: String(form.description ?? ''),
            uid: String(form.uid ?? crypto.randomUUID()),
            dtstamp: now,
            ...(type === 'task'
              ? {
                  due_date: due.index || '',
                  due_local: due.local,
                  time_mode: due.mode,
                  timezone:
                    due.mode === 'zoned' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '',
                  completed: form.status === 'COMPLETED',
                }
              : {
                  start_date: start.index || now,
                  start_local: start.local,
                  end_date: end.index || '',
                  end_local: end.local,
                  time_mode: start.mode,
                  timezone:
                    start.mode === 'zoned' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '',
                }),
          };
    const saveValues = { ...values } as Record<string, unknown>;
    if (editing?.masterId && type === 'event' && form.recurrence_scope === 'series') {
      for (const field of [
        'start_date',
        'start_local',
        'end_date',
        'end_local',
        'all_day',
        'timezone',
        'time_mode',
      ])
        delete saveValues[field];
    }
    savingRef.current = true;
    setSaving(true);
    try {
      let createdContainerName = '';
      if (creatingNewList) {
        const createdList = await offlineCollection('lists').create({
          owner,
          name: trimmedListName,
          description: '',
          color,
        });
        saveValues.list = createdList.id;
        set('list', createdList.id);
        setNewListName('');
        createdContainerName = trimmedListName;
      }
      if (creatingNewCalendar) {
        const createdCalendar = await offlineCollection('calendars').create({
          owner,
          name: trimmedCalendarName,
          description: '',
          color,
        });
        saveValues.calendar = createdCalendar.id;
        set('calendar', createdCalendar.id);
        setNewCalendarName('');
        createdContainerName = trimmedCalendarName;
      }
      if (editing?.masterId && type === 'event' && form.recurrence_scope === 'occurrence') {
        const recurrenceId = String(
          form.recurrence_id ?? editing.fields?.recurrence_id ?? editing.id.split(':')[1] ?? '',
        );
        await offlineRecurrence(editing.masterId, 'override', recurrenceId, saveValues);
        onCreated();
        close();
        return;
      }
      const targetId = editing?.masterId ?? editing?.id ?? savedRecordId.current;
      const record = targetId
        ? await offlineCollection(collection).update(targetId, saveValues)
        : await offlineCollection(collection).create(saveValues);
      savedRecordId.current = record.id;
      if (type === 'list' || type === 'calendar') {
        onCreated();
        close();
        return;
      }
      if (navigator.onLine && (reminders.length > 0 || reminderOffsets.length > 0)) {
        await waitForOfflineRecord(collection, record.id);
        const targetAt = type === 'task' ? record.due_date : record.start_date;
        const targetInstant = new Date(String(targetAt)).toISOString();
        for (const reminder of reminders) {
          const stillWanted = reminderOffsets.includes(reminder.offsetMinutes) && new Date(reminder.at).getTime() === new Date(targetInstant).getTime();
          if (!stillWanted) {
            const response = await apiFetch(`/api/reminders/${encodeURIComponent(reminder.id)}`, {
              method: 'DELETE', headers: { Authorization: `Bearer ${pb.authStore.token}` },
            });
            if (!response.ok) throw new Error('Could not remove an old reminder.');
          }
        }
        const remaining = reminders.filter((reminder) => reminderOffsets.includes(reminder.offsetMinutes) && new Date(reminder.at).getTime() === new Date(targetInstant).getTime());
        for (const offsetMinutes of reminderOffsets) {
          if (remaining.some((item) => item.offsetMinutes === offsetMinutes)) continue;
          const response = await apiFetch('/api/reminders', {
            method: 'POST',
            headers: { Authorization: `Bearer ${pb.authStore.token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetKind: type, targetId: record.id, at: targetInstant, offsetMinutes, channel: 'in-app' }),
          });
          if (!response.ok && response.status !== 409) throw new Error('Could not save the reminders. Try again when connected.');
        }
      }
      const containerId = String(type === 'task' ? record.list : record.calendar);
      const container = lists.find((item) => item.id === containerId);
      const entry: Entry = {
        id: record.id,
        title: String(record.title),
        description: String(record.description ?? ''),
        date: String(record.due_date || record.start_date || '').slice(0, 10),
        time: record.all_day ? undefined : String(record.start_date ?? '').slice(11, 16),
        containerId,
        list: container?.name ?? (createdContainerName || (type === 'task' ? 'Tasks' : 'Calendar')),
        color: container?.color ?? color,
        type: type as 'task' | 'event',
        done: Boolean(record.completed || record.status === 'COMPLETED'),
        fields: record,
      };
      const index = entries.findIndex((item) => item.id === entry.id);
      if (index >= 0) entries[index] = entry;
      else entries.push(entry);
      onCreated();
      close();
    } catch (reason) {
      set(
        'error',
        savedRecordId.current
          ? `Entry saved on this device. ${reason instanceof Error ? reason.message : 'Could not finish saving.'}`
          : 'Could not save this entry.',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!editing || savingRef.current) return;
    const recurrenceId = editing.fields?.recurrence_id;
    const occurrence = editing.masterId && recurrenceId && window.confirm('Delete just this occurrence? Choose Cancel to delete the whole series.');
    if (!window.confirm(occurrence ? 'Delete this occurrence?' : 'Delete this entry or series?')) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (occurrence && editing.masterId) await offlineRecurrence(editing.masterId, 'cancel', String(recurrenceId));
      else await offlineCollection(type === 'task' ? 'todos' : 'events').delete(editing.masterId ?? editing.id);
      onCreated();
      close();
    } catch {
      set('error', 'Could not delete this entry.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const renderTitleContainerSelect = (entryType: 'task' | 'event') => {
    const activeContainers = getActiveContainers(lists);
    if (entryType === 'event') {
      const calendars = activeContainers.filter((container) => container.kind === 'calendar');
      return (
        <select
          className="composer-title-select"
          aria-label="Calendar"
          value={String(form.calendar ?? '')}
          onChange={(event) => set('calendar', event.target.value)}
        >
          {calendars.map((calendar) => (
            <option key={calendar.id} value={calendar.id}>
              {calendar.name}
            </option>
          ))}
          <option value={CREATE_NEW_CALENDAR_VALUE}>+ Create new</option>
        </select>
      );
    }
    const taskLists = activeContainers.filter((container) => container.kind === 'list');
    return (
      <select
        className="composer-title-select"
        aria-label="List"
        value={String(form.list ?? '')}
        onChange={(event) => set('list', event.target.value)}
      >
        {taskLists.map((list) => (
          <option key={list.id} value={list.id}>
            {list.name}
          </option>
        ))}
        <option value={CREATE_NEW_LIST_VALUE}>+ Create new</option>
      </select>
    );
  };
  const renderNewContainerInput = (entryType: 'task' | 'event') => {
    if (entryType === 'event' && form.calendar === CREATE_NEW_CALENDAR_VALUE) {
      return (
        <label className="event-calendar-field">
          New calendar name
          <input
            type="text"
            value={newCalendarName}
            placeholder="Calendar name"
            onChange={(event) => setNewCalendarName(event.target.value)}
          />
        </label>
      );
    }
    if (entryType === 'task' && form.list === CREATE_NEW_LIST_VALUE) {
      return (
        <label className="event-calendar-field">
          New list name
          <input
            type="text"
            value={newListName}
            placeholder="List name"
            onChange={(event) => setNewListName(event.target.value)}
          />
        </label>
      );
    }
    return null;
  };
  const renderExtraFields = (entryType: 'task' | 'event') => (
    <div className="ical-fields">
      {editing?.masterId && entryType === 'event' && (
        <label>
          Edit scope
          <select
            value={String(form.recurrence_scope ?? 'occurrence')}
            onChange={(e) => set('recurrence_scope', e.target.value)}
          >
            <option value="occurrence">This occurrence</option>
            <option value="series">Whole series</option>
          </select>
        </label>
      )}
      <label>
        Created / updated
        <input
          type="datetime-local"
          value={String(form.dtstamp ?? '').slice(0, 16)}
          onChange={(e) =>
            set('dtstamp', e.target.value ? new Date(e.target.value).toISOString() : '')
          }
        />
      </label>
      {entryType === 'task' && (
        <label>
          Due
          <input
            type="datetime-local"
            value={recordToLocal(form.due_local ?? form.due_date, false)}
            onChange={(e) => set('due_local', e.target.value)}
          />
        </label>
      )}
      <label>
        Repeat
        <select
          value={String(form.repeat ?? 'none')}
          onChange={(e) => set('repeat', e.target.value)}
        >
          <option value="none">Does not repeat</option>
          <option value="daily">Every day</option>
          <option value="weekdays">Weekdays</option>
          <option value="weekly">Every week</option>
          <option value="monthly">Every month</option>
          <option value="yearly">Every year</option>
          <option value="custom">Imported custom rule</option>
        </select>
      </label>
      <section className="reminder-editor" aria-label="Reminders">
        <strong>Reminders</strong>
        {reminderOffsets.map((offset) => (
          <div key={offset} className="reminder-editor-row">
            <span>{reminderLabel(offset)}</span>
            <button type="button" aria-label={`Remove ${reminderLabel(offset)} reminder`} onClick={() => setReminderOffsets((current) => current.filter((item) => item !== offset))}>Remove</button>
          </div>
        ))}
        <div className="reminder-editor-row">
          <select aria-label="Reminder offset" value={reminderChoice} onChange={(event) => setReminderChoice(Number(event.target.value))}>
            <option value={-10080}>1 week before</option>
            <option value={-1440}>1 day before</option>
            <option value={-60}>1 hour before</option>
            <option value={-30}>30 minutes before</option>
            <option value={-15}>15 minutes before</option>
            <option value={0}>At start</option>
          </select>
          <button type="button" disabled={reminderOffsets.includes(reminderChoice)} onClick={() => setReminderOffsets((current) => [...current, reminderChoice])}>Add reminder</button>
        </div>
      </section>
      {textFields(entryType).map(([key, label]) => (
        <label key={key}>
          {label}
          <input value={String(form[key] ?? '')} onChange={(e) => set(key, e.target.value)} />
        </label>
      ))}
    </div>
  );
  return (
    <div
      className={`modal-backdrop ${type === 'task' ? 'task-sheet-backdrop' : type === 'event' ? 'event-dialog-backdrop' : ''} ${closing ? 'is-closing' : ''}`}
      onMouseDown={close}
      onAnimationEnd={finishClose}
    >
      <div
        className={`composer create-modal ${type === 'task' ? 'task-sheet' : type === 'event' ? 'event-dialog' : ''}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="composer-header">
          <h2>{editing ? 'Edit' : 'Create new'}</h2>
          <button type="button" className="icon-button" onClick={close} aria-label="Close">
            <X size={19} />
          </button>
        </div>
        <Tabs
          value={type}
          onValueChange={editing ? undefined : onTypeChange}
          className={`create-tabs ${listOnly ? 'create-tabs-list-only' : ''} ${taskEventOnly ? 'create-tabs-task-event-only' : ''}`}
        >
          <TabsList className="create-tabs-list">
            <span
              className="create-tabs-track"
              style={{ transform: `translateX(calc(${tabIndex} * (100% + 3px)))` }}
              aria-hidden="true"
            />
            {!listOnly && (
              <TabsTrigger value="task" disabled={Boolean(editing)}>
                Task
              </TabsTrigger>
            )}
            {!listOnly && (
              <TabsTrigger value="event" disabled={Boolean(editing)}>
                Event
              </TabsTrigger>
            )}
            {!taskEventOnly && (
              <TabsTrigger value="list" disabled={Boolean(editing)}>
                List
              </TabsTrigger>
            )}
            {!taskEventOnly && (
              <TabsTrigger value="calendar" disabled={Boolean(editing)}>
                Calendar
              </TabsTrigger>
            )}
          </TabsList>
          {(['task', 'event'] as const).map((entryType) => (
            <TabsContent value={entryType} key={entryType}>
              <CreateFields
                title={String(form.title ?? '')}
                setTitle={(value) => set('title', value)}
                titleTrailing={renderTitleContainerSelect(entryType)}
                description={String(form.description ?? '')}
                setDescription={(value) => set('description', value)}
                placeholder={entryType === 'task' ? 'What needs doing?' : 'What is happening?'}
                onOpenTask={onOpenTask}
              />
              {entryType === 'task' && (
                <>
                  {form.list === CREATE_NEW_LIST_VALUE && (
                    <div className="ical-fields task-primary-fields">
                      {renderNewContainerInput('task')}
                    </div>
                  )}
                  <ChecklistEditor
                    items={parseChecklist(form.checklist)}
                    onChange={(items) => set('checklist', JSON.stringify(items))}
                  />
                </>
              )}
              {entryType === 'event' && (
                <div className="ical-fields event-primary-fields">
                  {renderNewContainerInput('event')}
                  <label>
                    Start
                    <input
                      type={form.all_day === true ? 'date' : 'datetime-local'}
                      value={recordToLocal(form.start_local ?? form.start_date, form.all_day === true)}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        setForm((current) => {
                          const next: Form = { ...current, start_local: nextStart };
                          if (current.all_day !== true && !manualEndRef.current) {
                            const defaultEnd = addOneHourLocal(nextStart);
                            if (defaultEnd) next.end_local = defaultEnd;
                          }
                          return next;
                        });
                      }}
                    />
                  </label>
                  <label>
                    End
                    <input
                      type={form.all_day === true ? 'date' : 'datetime-local'}
                      value={recordToLocal(form.end_local ?? form.end_date, form.all_day === true)}
                      onChange={(e) => {
                        manualEndRef.current = Boolean(e.target.value);
                        set('end_local', e.target.value);
                      }}
                    />
                  </label>
                  <label className="checkbox-field event-all-day-field">
                    <input
                      type="checkbox"
                      checked={Boolean(form.all_day)}
                      onChange={(e) => set('all_day', e.target.checked)}
                    />{' '}
                    All day
                  </label>
                </div>
              )}
              <details className="advanced-options">
                <summary>Advanced options</summary>
                {renderExtraFields(entryType)}
              </details>
            </TabsContent>
          ))}
          <TabsContent value="list">
            <ResourceForm
              key={`list-${open}`}
              resource={listResource}
              initialValues={{
                name: String(form.title ?? ''),
                description: String(form.description ?? ''),
                color,
              }}
              fieldRenderers={[taskboardColorField]}
              columns={1}
              submitLabel="Create list"
              onSubmit={saveContainer}
            />
          </TabsContent>
          <TabsContent value="calendar">
            <ResourceForm
              key={`calendar-${open}`}
              resource={calendarResource}
              initialValues={{
                name: String(form.title ?? ''),
                description: String(form.description ?? ''),
                color,
              }}
              fieldRenderers={[taskboardColorField]}
              columns={1}
              submitLabel="Create calendar"
              onSubmit={saveContainer}
            />
          </TabsContent>
        </Tabs>
        {Boolean(form.error) && <p className="form-error">{String(form.error)}</p>}
        {editing && (type === 'task' || type === 'event') && (
          <button type="button" className="button destructive-button" disabled={saving} onClick={() => void remove()}>Delete</button>
        )}
        {type !== 'list' && type !== 'calendar' && (
          <button
            className="button button-primary composer-save"
            disabled={saving}
            onClick={() => void save()}
          >
            <Plus size={17} /> {editing ? 'Save changes' : `Create ${type}`}
          </button>
        )}
      </div>
    </div>
  );
}
