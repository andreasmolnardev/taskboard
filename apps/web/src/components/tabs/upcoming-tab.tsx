import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Filter, MoreHorizontal } from 'lucide-react';
import { entries, formatDate, formatDateKey, getActiveContainers, lists, type Entry } from '../../data';
import { offlineCollection } from '../../offline';
import { CalendarMonth } from '../calendar-month';
import { MobileHeaderActions } from '../app/mobile-header-slot';

const DEFAULT_VISIBLE = 5;

function plainPreview(value: string) {
  return value.replace(/[#*_`~>[\]()]/g, '').replace(/\s+/g, ' ').trim();
}

function dayDiff(dateKey: string, todayKey: string) {
  const a = new Date(`${dateKey}T12:00:00`).getTime();
  const b = new Date(`${todayKey}T12:00:00`).getTime();
  return Math.round((a - b) / 86400000);
}

function taskDueLabel(dateKey: string, todayKey: string) {
  const diff = dayDiff(dateKey, todayKey);
  if (diff < 0) return `Overdue · ${formatDate(dateKey)}`;
  if (diff === 0) return 'Due today';
  if (diff === 1) return 'Due tomorrow';
  if (diff <= 7) return `Due in ${diff} days`;
  return formatDate(dateKey);
}

function eventDateLabel(dateKey: string, todayKey: string) {
  const diff = dayDiff(dateKey, todayKey);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return formatDate(dateKey);
}

function priorityRank(entry: Entry) {
  const raw = Number(entry.fields?.priority ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 99;
  return raw;
}

function parseTaskStart(entry: Entry): Date | null {
  const rawLocal = String(entry.fields?.start_local ?? '').trim();
  const rawDate = String(entry.fields?.start_date ?? '').trim();
  const timeMode = String(entry.fields?.time_mode ?? '').trim();

  if (rawLocal && (timeMode === 'floating' || timeMode === 'date' || !rawDate)) {
    const compactDate = rawLocal.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (compactDate) {
      return new Date(Number(compactDate[1]), Number(compactDate[2]) - 1, Number(compactDate[3]), 0, 0, 0, 0);
    }
    const compactDateTime = rawLocal.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/);
    if (compactDateTime) {
      return new Date(
        Number(compactDateTime[1]),
        Number(compactDateTime[2]) - 1,
        Number(compactDateTime[3]),
        Number(compactDateTime[4]),
        Number(compactDateTime[5]),
        Number(compactDateTime[6]),
        0,
      );
    }
    const isoDate = rawLocal.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDate) {
      return new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]), 0, 0, 0, 0);
    }
    const isoDateTime = rawLocal.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (isoDateTime) {
      return new Date(
        Number(isoDateTime[1]),
        Number(isoDateTime[2]) - 1,
        Number(isoDateTime[3]),
        Number(isoDateTime[4]),
        Number(isoDateTime[5]),
        Number(isoDateTime[6] ?? 0),
        0,
      );
    }
  }

  if (rawDate) {
    const normalized = rawDate.replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/, '$1T$2');
    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }

  return null;
}

export function isUpcomingTask(entry: Entry, now: Date) {
  if (entry.type !== 'task' || entry.done) return false;
  const start = parseTaskStart(entry);
  return !start || start.getTime() <= now.getTime();
}

function sortTasksByUrgency(items: Entry[], todayKey: string) {
  return [...items].sort((a, b) => {
    if (Boolean(a.done) !== Boolean(b.done)) return a.done ? 1 : -1;
    const bucket = (entry: Entry) => {
      if (!entry.date) return 4;
      const d = dayDiff(entry.date, todayKey);
      return d === 0 ? 0 : d > 0 && d <= 3 ? 1 : d < 0 ? 2 : 3;
    };
    const bucketDiff = bucket(a) - bucket(b);
    if (bucketDiff !== 0) return bucketDiff;
    if (a.date && b.date) {
      const diff = dayDiff(a.date, todayKey) - dayDiff(b.date, todayKey);
      if (diff !== 0) return diff;
    }
    const prioDiff = priorityRank(a) - priorityRank(b);
    if (prioDiff !== 0) return prioDiff;
    return (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title);
  });
}

function sortEventsUpcoming(items: Entry[], todayKey: string) {
  return [...items].sort((a, b) => {
    const aPast = a.date < todayKey;
    const bPast = b.date < todayKey;
    if (aPast !== bPast) return aPast ? 1 : -1;
    return a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '');
  });
}

export function UpcomingTab({
  onEdit,
  onChanged,
  onOpenMonth,
}: {
  onEdit: (entry: Entry) => void;
  onChanged: () => void;
  onOpenMonth: (year: number, month: number) => void;
}) {
  const now = new Date();
  const todayKey = formatDateKey(now);
  const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'task' | 'event'>('all');
  const [showAllTasks, setShowAllTasks] = useState(false);
  const [showAllEvents, setShowAllEvents] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const sortedTasks = sortTasksByUrgency(
    entries.filter((entry) => isUpcomingTask(entry, now)),
    todayKey,
  );
  const sortedEvents = sortEventsUpcoming(
    entries.filter((entry) => entry.type === 'event' && Boolean(entry.date)),
    todayKey,
  );

  const visibleTasks = showAllTasks ? sortedTasks : sortedTasks.slice(0, DEFAULT_VISIBLE);
  const visibleEvents = showAllEvents ? sortedEvents : sortedEvents.slice(0, DEFAULT_VISIBLE);
  const hiddenTaskCount = Math.max(0, sortedTasks.length - DEFAULT_VISIBLE);
  const hiddenEventCount = Math.max(0, sortedEvents.length - DEFAULT_VISIBLE);

  const toggleTask = async (entry: Entry) => {
    if (busyId) return;
    const completed = !entry.done;
    setBusyId(entry.id);
    try {
      await offlineCollection('todos').update(entry.masterId ?? entry.id, {
        completed,
        status: completed ? 'COMPLETED' : 'NEEDS-ACTION',
        completed_at: completed ? new Date().toISOString() : '',
      });
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  const activeContainers = getActiveContainers(lists);
  const showTasks = (filter === 'all' || filter === 'task') && visibleTasks.length > 0;
  const showEvents = (filter === 'all' || filter === 'event') && visibleEvents.length > 0;

  return (
    <>
      <MobileHeaderActions>
        <div className="filter-wrap">
          <button
            type="button"
            className={`relative rounded-md p-2 text-muted-foreground hover:bg-muted ${filter !== 'all' ? 'text-primary' : ''}`}
            aria-label="Filter upcoming"
            aria-expanded={filterOpen}
            onClick={() => setFilterOpen(!filterOpen)}
          >
            <Filter className="size-4" />
            {filter !== 'all' && (
              <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" />
            )}
          </button>
          {filterOpen && (
            <div className="popover filter-popover">
              <strong>Show only</strong>
              {(['all', 'task', 'event'] as const).map((value) => (
                <button
                  key={value}
                  onClick={() => {
                    setFilter(value);
                    setFilterOpen(false);
                  }}
                >
                  <span className={`radio ${filter === value ? 'checked' : ''}`} />
                  {value === 'all' ? 'Everything' : `${value[0].toUpperCase()}${value.slice(1)}s`}
                </button>
              ))}
            </div>
          )}
        </div>
      </MobileHeaderActions>
      <header className="page-header mobile-header-hidden">
        <h1>Upcoming</h1>
        <div className="header-actions">
          <div className="filter-wrap">
            <button
              className={`button button-quiet ${filter !== 'all' ? 'selected' : ''}`}
              onClick={() => setFilterOpen(!filterOpen)}
            >
              <Filter size={16} /> Filter <ChevronDown size={15} />
            </button>
            {filterOpen && (
              <div className="popover filter-popover">
                <strong>Show only</strong>
                {(['all', 'task', 'event'] as const).map((value) => (
                  <button
                    key={value}
                    onClick={() => {
                      setFilter(value);
                      setFilterOpen(false);
                    }}
                  >
                    <span className={`radio ${filter === value ? 'checked' : ''}`} />
                    {value === 'all' ? 'Everything' : `${value[0].toUpperCase()}${value.slice(1)}s`}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>
      <section className="calendar-strip" aria-label="Upcoming months">
        <CalendarMonth
          year={currentMonth.getFullYear()}
          month={currentMonth.getMonth()}
          onExpand={() => onOpenMonth(currentMonth.getFullYear(), currentMonth.getMonth())}
        />
        <CalendarMonth
          year={nextMonth.getFullYear()}
          month={nextMonth.getMonth()}
          onExpand={() => onOpenMonth(nextMonth.getFullYear(), nextMonth.getMonth())}
        />
      </section>
      {activeContainers.length > 0 && (
        <div className="list-legend-wrap">
          <div className="list-legend-pill" aria-label="Calendars and lists">
            {activeContainers.map((list) => (
              <span key={list.id}>
                <i style={{ background: list.color }} />
                {list.name}
              </span>
            ))}
          </div>
        </div>
      )}
      {(showTasks || showEvents) && (
        <section className={`upcoming-columns ${showTasks && showEvents ? '' : 'is-single'}`}>
          {showTasks && (
            <div className="upcoming-column" aria-label="Upcoming tasks">
              <h2>Tasks</h2>
              <div className="upcoming-list">
                {visibleTasks.map((entry) => (
                  <article
                    className={`upcoming-item ${entry.done ? 'is-done' : ''}`}
                    key={entry.id}
                  >
                    <button
                      type="button"
                      className={`entry-icon entry-checkbox ${entry.done ? 'is-checked' : ''}`}
                      style={{ color: entry.color }}
                      onClick={() => void toggleTask(entry)}
                      disabled={busyId === entry.id}
                      role="checkbox"
                      aria-checked={Boolean(entry.done)}
                      aria-label={`${entry.done ? 'Reopen' : 'Complete'} ${entry.title}`}
                    >
                      <span className="entry-checkbox-box" aria-hidden="true">
                        {entry.done && <Check size={13} strokeWidth={2.75} />}
                      </span>
                    </button>
                    <div className="upcoming-item-body">
                      <span className="upcoming-item-meta">
                        <i style={{ background: entry.color }} />
                        {entry.list}
                        {entry.date ? ` · ${taskDueLabel(entry.date, todayKey)}` : ''}
                      </span>
                      <strong>{entry.title}</strong>
                      {entry.description && (
                        <p className="upcoming-item-desc">{plainPreview(entry.description)}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      className="icon-button upcoming-item-more"
                      aria-label={`Edit ${entry.title}`}
                      onClick={() => onEdit(entry)}
                    >
                      <MoreHorizontal size={17} />
                    </button>
                  </article>
                ))}
              </div>
              {hiddenTaskCount > 0 && (
                <button
                  type="button"
                  className="upcoming-more-btn"
                  onClick={() => setShowAllTasks((open) => !open)}
                >
                  {showAllTasks ? (
                    <>
                      <ChevronUp size={15} /> Show fewer tasks
                    </>
                  ) : (
                    <>
                      <ChevronDown size={15} /> {hiddenTaskCount} more{' '}
                      {hiddenTaskCount === 1 ? 'task' : 'tasks'}
                    </>
                  )}
                </button>
              )}
            </div>
          )}
          {showEvents && (
            <div className="upcoming-column" aria-label="Upcoming events">
              <h2>Events</h2>
              <div className="upcoming-list">
                {visibleEvents.map((entry) => (
                  <article className="upcoming-item" key={entry.id}>
                    <span className="upcoming-event-time">{entry.time ?? 'All day'}</span>
                    <div className="upcoming-item-body">
                      <span className="upcoming-item-meta">
                        <i style={{ background: entry.color }} />
                        {entry.list} · {eventDateLabel(entry.date, todayKey)}
                      </span>
                      <strong>{entry.title}</strong>
                      {entry.description && (
                        <p className="upcoming-item-desc">{plainPreview(entry.description)}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      className="icon-button upcoming-item-more"
                      aria-label={`Edit ${entry.title}`}
                      onClick={() => onEdit(entry)}
                    >
                      <MoreHorizontal size={17} />
                    </button>
                  </article>
                ))}
              </div>
              {hiddenEventCount > 0 && (
                <button
                  type="button"
                  className="upcoming-more-btn"
                  onClick={() => setShowAllEvents((open) => !open)}
                >
                  {showAllEvents ? (
                    <>
                      <ChevronUp size={15} /> Show fewer events
                    </>
                  ) : (
                    <>
                      <ChevronDown size={15} /> {hiddenEventCount} more{' '}
                      {hiddenEventCount === 1 ? 'event' : 'events'}
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}
