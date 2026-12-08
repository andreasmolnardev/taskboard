import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Filter } from 'lucide-react';

import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';
import { entries, formatDate, formatDateKey, getWeekStart, type Entry } from '../../data';

import { FullMonthCalendar } from '../full-month-calendar';
import { TimeGrid, type TimeGridEvent } from '../time-grid';
import { MobileHeaderActions } from '../app/mobile-header-slot';

function getWeekNumber(date: Date) {
  const thursday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  return Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function addDays(date: Date, amount: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function addMonths(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function parseMonth(value: string | undefined) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return new Date(year, month - 1, 1);
}

function monthDifference(from: Date, to: Date) {
  return (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
}

function entryToTimeGrid(entry: Entry): TimeGridEvent {
  const allDay = entry.type === 'task' || Boolean(entry.fields?.all_day);
  const start = allDay
    ? new Date(`${entry.date}T00:00:00`)
    : new Date(String(entry.fields?.start_date ?? `${entry.date}T${entry.time ?? '00:00'}:00`));
  const storedEnd = entry.fields?.end_date;
  const end = storedEnd
    ? new Date(String(storedEnd))
    : new Date(start.getTime() + (allDay ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000));
  return {
    id: entry.id,
    title: entry.title,
    description: entry.description,
    color: entry.color,
    start,
    end,
    allDay,
  };
}

export function CalendarTab({
  onDayClick,
  onEdit,
  initialMonth,
}: {
  onDayClick: (date: Date) => void;
  onEdit: (entry: Entry) => void;
  initialMonth?: string;
}) {
  const [view, setView] = useState<'day' | 'week' | 'month'>('month');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'task' | 'event'>('all');
  const [today] = useState(() => new Date());
  const requestedMonth = parseMonth(initialMonth);
  const [monthAnchor, setMonthAnchor] = useState(requestedMonth ?? today);
  const [selectedDate, setSelectedDate] = useState(requestedMonth ?? today);
  const [todayVisible, setTodayVisible] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const visibleEntries = entries.filter((entry) => filter === 'all' || entry.type === filter);
  const selectedKey = formatDateKey(selectedDate);
  const entriesForDay = (date: Date) => {
    const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const dayEnd = addDays(dayStart, 1);
    return visibleEntries.filter((entry) => {
      const event = entryToTimeGrid(entry);
      return event.end > dayStart && event.start < dayEnd;
    });
  };

  const weekStartsOn = getWeekStart() === 'monday' ? 1 : 0;
  const todayWeekStart = new Date(today);
  todayWeekStart.setDate(today.getDate() - ((today.getDay() - weekStartsOn + 7) % 7));
  const selectedWeekStart = new Date(selectedDate);
  selectedWeekStart.setDate(
    selectedDate.getDate() - ((selectedDate.getDay() - weekStartsOn + 7) % 7),
  );
  const heading =
    view === 'day'
      ? formatDate(selectedKey)
      : view === 'week'
        ? `Week ${getWeekNumber(selectedWeekStart)}`
        : selectedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const pageRadius = view === 'day' ? 14 : 6;
  const pageCount = pageRadius * 2 + 1;

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const container = scrollRef.current;
      const targetIndex = pageRadius;
      const page = pageRefs.current[targetIndex];
      if (!container || !page) return;
      if (view === 'month') {
        container.scrollTop = page.offsetTop - (container.clientHeight - page.offsetHeight) / 2;
      } else {
        container.scrollLeft = page.offsetLeft - (container.clientWidth - page.offsetWidth) / 2;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [view, pageRadius, monthAnchor]);

  useEffect(() => {
    if (view === 'month') return;
    const container = scrollRef.current;
    const todayPage = pageRefs.current[pageRadius];
    if (!container || !todayPage) return;

    const observer = new IntersectionObserver(([entry]) => setTodayVisible(entry.isIntersecting), {
      root: container,
      threshold: 0.1,
    });
    observer.observe(todayPage);
    return () => observer.disconnect();
  }, [view, pageRadius]);

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const container = event.currentTarget;
    const position =
      view === 'month'
        ? container.scrollTop + container.clientHeight / 2
        : container.scrollLeft + container.clientWidth / 2;
    const pages = Array.from(container.children) as HTMLDivElement[];
    const index = pages.reduce((closest, page, pageIndex) => {
      const pageCenter =
        view === 'month'
          ? page.offsetTop + page.offsetHeight / 2
          : page.offsetLeft + page.offsetWidth / 2;
      const closestCenter =
        view === 'month'
          ? pages[closest].offsetTop + pages[closest].offsetHeight / 2
          : pages[closest].offsetLeft + pages[closest].offsetWidth / 2;
      return Math.abs(pageCenter - position) < Math.abs(closestCenter - position)
        ? pageIndex
        : closest;
    }, 0);
    const offset = index - pageRadius;
    const nextDate =
      view === 'month'
        ? addMonths(monthAnchor, offset)
        : view === 'week'
          ? addDays(todayWeekStart, offset * 7)
          : addDays(today, offset);
    setSelectedDate(nextDate);
  };

  const shiftMonth = (amount: number) => {
    const target = addMonths(selectedDate, amount);
    const offset = monthDifference(monthAnchor, target);
    setSelectedDate(target);
    if (Math.abs(offset) > pageRadius) {
      setMonthAnchor(target);
      return;
    }
    requestAnimationFrame(() => {
      const container = scrollRef.current;
      const page = pageRefs.current[pageRadius + offset];
      if (!container || !page) return;
      container.scrollTop = page.offsetTop - (container.clientHeight - page.offsetHeight) / 2;
    });
  };

  const jumpToToday = () => {
    setSelectedDate(today);
    setTodayVisible(true);
    const offset = view === 'month' ? monthDifference(monthAnchor, today) : 0;
    if (view === 'month' && Math.abs(offset) > pageRadius) {
      setMonthAnchor(today);
      return;
    }
    requestAnimationFrame(() => {
      const container = scrollRef.current;
      const page = pageRefs.current[pageRadius + offset];
      if (!container || !page) return;
      if (view === 'month') {
        container.scrollTop = page.offsetTop - (container.clientHeight - page.offsetHeight) / 2;
      } else {
        container.scrollLeft = page.offsetLeft - (container.clientWidth - page.offsetWidth) / 2;
      }
    });
  };

  const showTodayButton =
    view === 'month'
      ? selectedDate.getFullYear() !== today.getFullYear() ||
        selectedDate.getMonth() !== today.getMonth()
      : !todayVisible;

  return (
    <div className="calendar-page">
      <MobileHeaderActions>
        <div className="filter-wrap">
          <button
            type="button"
            className={`relative rounded-md p-2 text-muted-foreground hover:bg-muted ${filter !== 'all' ? 'text-primary' : ''}`}
            aria-label="Filter calendar"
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
      <header className="page-header">
        <div className="calendar-heading-group">
          <h1>{heading}</h1>
          <div className="flex items-center gap-2">
            {showTodayButton && (
              <button
                type="button"
                className="button button-quiet calendar-today-button md:hidden"
                aria-label="Jump to today"
                onClick={jumpToToday}
              >
                Today
              </button>
            )}
            {view === 'month' && (
              <div className="calendar-month-navigation" aria-label="Change month">
                <button
                  type="button"
                  className="calendar-month-arrow"
                  aria-label="Previous month"
                  onClick={() => shiftMonth(-1)}
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="calendar-month-arrow"
                  aria-label="Next month"
                  onClick={() => shiftMonth(1)}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        </div>
        <Tabs
          value={view}
          onValueChange={(value) => {
            const nextView = value as typeof view;
            if (nextView === 'month') setMonthAnchor(selectedDate);
            setView(nextView);
          }}
          className="calendar-view-tabs"
        >
          <TabsList className="create-tabs-list">
            <span
              className="create-tabs-track"
              style={{
                width: 'calc((100% - 11px) / 3)',
                transform: `translateX(calc(${view === 'day' ? 0 : view === 'week' ? 1 : 2} * (100% + 3px)))`,
              }}
              aria-hidden="true"
            />
            <TabsTrigger value="day">Day</TabsTrigger>
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="month">Month</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="header-actions">
          {showTodayButton && (
            <button
              type="button"
              className="button button-quiet calendar-today-button hidden md:inline-flex"
              aria-label="Jump to today"
              onClick={jumpToToday}
            >
              {view === 'month' ? 'Today' : 'Jump to today'}
            </button>
          )}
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
      {view === 'day' && (
        <section
          className="calendar-scroll calendar-day-scroll"
          onScroll={handleScroll}
          ref={scrollRef}
        >
          {Array.from({ length: pageCount }, (_, index) => {
            const date = addDays(today, index - pageRadius);
            const dateKey = formatDateKey(date);
            const dateEntries = entriesForDay(date);
            return (
              <div
                className="calendar-day-page calendar-view-panel"
                key={dateKey}
                ref={(element) => {
                  pageRefs.current[index] = element;
                }}
              >
                {dateEntries.length > 0 ? (
                  <TimeGrid
                    className="calendar-day-time-grid"
                    rangeStart={new Date(date.getFullYear(), date.getMonth(), date.getDate())}
                    rangeEnd={addDays(
                      new Date(date.getFullYear(), date.getMonth(), date.getDate()),
                      1,
                    )}
                    events={dateEntries.map(entryToTimeGrid)}
                    now={new Date()}
                    startHour={6}
                    pixelsPerMinute={0.75}
                    renderEvent={(event: TimeGridEvent) => (
                      <button
                        onClick={() => onEdit(dateEntries.find((entry) => entry.id === event.id)!)}
                      >
                        {event.title}
                      </button>
                    )}
                  />
                ) : (
                  <p className="calendar-view-empty">No entries for this day.</p>
                )}
              </div>
            );
          })}
        </section>
      )}
      {view === 'week' && (
        <section
          className="calendar-scroll calendar-week-scroll"
          onScroll={handleScroll}
          ref={scrollRef}
        >
          {Array.from({ length: pageCount }, (_, index) => {
            const pageWeekStart = addDays(todayWeekStart, (index - pageRadius) * 7);

            return (
              <div
                className="calendar-week-page calendar-week-view"
                key={formatDateKey(pageWeekStart)}
                ref={(element) => {
                  pageRefs.current[index] = element;
                }}
              >
                <TimeGrid
                  className="calendar-week-time-grid"
                  rangeStart={pageWeekStart}
                  rangeEnd={addDays(pageWeekStart, 7)}
                  events={visibleEntries.map(entryToTimeGrid)}
                  now={new Date()}
                  startHour={6}
                  pixelsPerMinute={0.6}
                  renderEvent={(event: TimeGridEvent) => (
                    <button
                      onClick={() => onEdit(visibleEntries.find((entry) => entry.id === event.id)!)}
                    >
                      {event.title}
                    </button>
                  )}
                />
              </div>
            );
          })}
        </section>
      )}
      {view === 'month' && (
        <section
          className="calendar-scroll calendar-month-scroll"
          onScroll={handleScroll}
          ref={scrollRef}
        >
          {Array.from({ length: pageCount }, (_, index) => {
            const month = addMonths(monthAnchor, index - pageRadius);
            return (
              <div
                className="calendar-month-page calendar-view-month"
                key={`${month.getFullYear()}-${month.getMonth()}`}
                ref={(element) => {
                  pageRefs.current[index] = element;
                }}
              >
                <FullMonthCalendar
                  year={month.getFullYear()}
                  month={month.getMonth()}
                  entriesToShow={visibleEntries}
                  onDayClick={onDayClick}
                  onEntryEdit={onEdit}
                />
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
