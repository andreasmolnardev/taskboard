import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Filter, MoreHorizontal } from 'lucide-react';
import { entries, formatDate, formatDateKey, getActiveContainers, lists, type Entry } from '../../data';
import { offlineCollection } from '../../offline';
import { CalendarMonth } from '../calendar-month';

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

function sortTasksByUrgency(items: Entry[], todayKey: string) {
  return [...items].sort((a, b) => {
    if (Boolean(a.done) !== Boolean(b.done)) return a.done ? 1 : -1;
    const diffA = dayDiff(a.date, todayKey);
    const diffB = dayDiff(b.date, todayKey);
    const bucket = (d: number) => (d === 0 ? 0 : d > 0 && d <= 3 ? 1 : d < 0 ? 2 : 3);
    const bucketDiff = bucket(diffA) - bucket(diffB);
    if (bucketDiff !== 0) return bucketDiff;
    if (diffA !== diffB) return diffA - diffB;
    const prioDiff = priorityRank(a) - priorityRank(b);
    if (prioDiff !== 0) return prioDiff;
    return (a.time ?? '').localeCompare(b.time ?? '');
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

  const datedEntries = entries.filter((entry) => Boolean(entry.date));
  const sortedTasks = sortTasksByUrgency(
    datedEntries.filter((entry) => entry.type === 'task'),
    todayKey,
  );
  const sortedEvents = sortEventsUpcoming(
    datedEntries.filter((entry) => entry.type === 'event'),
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
  const showTasks = filter === 'all' || filter === 'task';
  const showEvents = filter === 'all' || filter === 'event';

  return (
    <>
      <header className="page-header">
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
      <section className={`upcoming-columns ${showTasks && showEvents ? '' : 'is-single'}`}>
        {showTasks && (
          <div className="upcoming-column" aria-label="Upcoming tasks">
            <h2>Tasks</h2>
            {visibleTasks.length === 0 ? (
              <p className="upcoming-empty">No upcoming tasks.</p>
            ) : (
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
                        {entry.list} · {taskDueLabel(entry.date, todayKey)}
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
            )}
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
            {visibleEvents.length === 0 ? (
              <p className="upcoming-empty">No upcoming events.</p>
            ) : (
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
            )}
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
    </>
  );
}
