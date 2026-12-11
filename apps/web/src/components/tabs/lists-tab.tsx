import { useEffect, useRef, useState } from 'react';
import { ArrowDownWideNarrow, ChevronDown, ChevronRight, Filter, Kanban, List, MoreHorizontal, Plus, Maximize2, CornerDownLeft } from 'lucide-react';
import { entries, getActiveContainers, getActiveDefaultListId, lists, type Entry, type EntryContainer } from '../../data';
import { pb } from '../../api/pocketbase';
import { EntryRow } from '../entry-row';
import { renderLayout } from '../../lib/slopstack';
import type { ResourceQuery } from '../../lib/slopstack/resource-client';
import { taskResource } from '../../resources/taskboard';
import { taskboardLayout } from '../../layouts/taskboard-layout';
import { offlineCollection } from '../../offline';
import { MobileHeaderActions } from '../app/mobile-header-slot';

export function ListsTab({
  onAdd,
  onEdit,
  onChanged,
  onExpandAddTask,
}: {
  onAdd: () => void;
  onEdit: (entry: Entry) => void;
  onChanged: () => void;
  onExpandAddTask?: (draft: { title: string; listId: string }) => void;
}) {
  const taskLists = getActiveContainers(lists).filter((list) => list.kind === 'list');
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const closeMenus = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') return;
      const container = menuRef.current;
      if (event instanceof MouseEvent && container?.contains(event.target as Node)) return;
      container?.querySelectorAll('details[open]').forEach((menu) => { menu.removeAttribute('open'); });
    };
    document.addEventListener('click', closeMenus);
    document.addEventListener('keydown', closeMenus);
    return () => {
      document.removeEventListener('click', closeMenus);
      document.removeEventListener('keydown', closeMenus);
    };
  }, []);
  const [selected, setSelected] = useState('');
  const [defaultListId, setDefaultListId] = useState(() => getActiveDefaultListId(pb.authStore.record?.id ?? 'anonymous', taskLists));
  const [inlineTitle, setInlineTitle] = useState('');
  const [inlineError, setInlineError] = useState('');
  const [inlineBusy, setInlineBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const targetListId = selected || defaultListId;
  useEffect(() => {
    const refresh = () => setDefaultListId(getActiveDefaultListId(pb.authStore.record?.id ?? 'anonymous', getActiveContainers(lists).filter((list) => list.kind === 'list')));
    refresh();
    window.addEventListener('taskboard-default-list-change', refresh);
    return () => window.removeEventListener('taskboard-default-list-change', refresh);
  }, []);
  useEffect(() => { setInlineError(''); }, [targetListId]);
  const submitInline = async () => {
    const title = inlineTitle.trim();
    if (!title || inlineBusy || !targetListId) return;
    setInlineBusy(true);
    try {
      await offlineCollection('todos').create({ title, list: targetListId, completed: false, status: 'NEEDS-ACTION' });
      setInlineTitle('');
      setInlineError('');
      onChanged();
      inputRef.current?.focus();
    } catch {
      setInlineError('Could not add task. Please try again.');
    } finally { setInlineBusy(false); }
  };
  const [projectView, setProjectView] = useState<'list' | 'board'>('list');
  const [projectMetaOpen, setProjectMetaOpen] = useState(false);
  const [completedOpen, setCompletedOpen] = useState(false);
  const [query, setQuery] = useState<ResourceQuery>({ sort: taskResource.query?.defaultSort });
  const [filterDraft, setFilterDraft] = useState('');
  useEffect(() => {
    if (selected && !taskLists.some((list) => list.id === selected)) setSelected('');
  }, [selected, taskLists]);
  useEffect(() => {
    try {
      setProjectView(localStorage.getItem(`taskboard-project-view:${selected}`) === 'board' ? 'board' : 'list');
    } catch {
      setProjectView('list');
    }
  }, [selected]);
  const taskCount = taskLists.reduce((total, list) => total + list.count, 0);
  const current: EntryContainer = taskLists.find((list) => list.id === selected) ?? {
    id: '', name: taskLists.length ? 'All lists' : 'No lists yet', color: 'var(--muted)', count: taskCount,
    description: taskLists.length ? 'Tasks from every list' : 'Create a list to organize your entries', kind: 'list', archived: false,
  };
  const listEntries = entries.filter((entry) => selected ? entry.containerId === selected : taskLists.some((list) => list.id === entry.containerId));
  const projectTasks = listEntries.filter((entry) => entry.type === 'task');
  const completedTasks = projectTasks.filter((entry) => entry.done).length;
  const projectProgress = projectTasks.length
    ? Math.round((completedTasks / projectTasks.length) * 100)
    : 0;
  const today = new Date().toISOString().slice(0, 10);
  const upcomingDeadlines = projectTasks.filter((entry) => entry.date >= today && !entry.done).length;
  const overdueTasks = projectTasks.filter((entry) => entry.date && entry.date < today && !entry.done).length;
  const updateProject = async (patch: Record<string, unknown>) => {
    if (!selected) return;
    await offlineCollection('lists').update(selected, patch);
    onChanged();
  };
  const setTaskStatus = async (entry: Entry, status: 'NEEDS-ACTION' | 'IN-PROCESS' | 'COMPLETED') => {
    await offlineCollection('todos').update(entry.id, {
      status,
      completed: status === 'COMPLETED',
      percent_complete: status === 'COMPLETED' ? '100' : '0',
    });
    onChanged();
  };
  const taskStatus = (entry: Entry) =>
    entry.done || entry.fields?.status === 'COMPLETED'
      ? 'COMPLETED'
      : entry.fields?.status === 'IN-PROCESS'
        ? 'IN-PROCESS'
        : 'NEEDS-ACTION';
  const orderedTasks = (status: 'NEEDS-ACTION' | 'IN-PROCESS' | 'COMPLETED') =>
    boardTasks
      .filter((entry) => taskStatus(entry) === status)
      .sort((a, b) => Number(a.fields?.sort_order ?? 0) - Number(b.fields?.sort_order ?? 0));
  const persistOrder = async (items: Entry[]) => {
    await Promise.all(items.map((entry, index) =>
      offlineCollection('todos').update(entry.id, { sort_order: index + 1 }),
    ));
    onChanged();
  };
  const reorderTask = async (entry: Entry, direction: -1 | 1) => {
    const group = orderedTasks(taskStatus(entry));
    const index = group.findIndex((item) => item.id === entry.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= group.length) return;
    [group[index], group[target]] = [group[target], group[index]];
    await persistOrder(group);
  };
  const filteredEntries = listEntries.filter((entry) => {
      const status = query.filters?.status;
      return !status || (status === 'COMPLETED' ? entry.done : entry.fields?.status === status);
    })
    .sort((a, b) => {
      if (query.sort === 'title') return a.title.localeCompare(b.title);
      if (query.sort === '-updated')
        return String(b.fields?.updated ?? '').localeCompare(String(a.fields?.updated ?? ''));
      return a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '');
    });
  const boardTasks = filteredEntries.filter((entry) => entry.type === 'task');
  const completedEntries = filteredEntries.filter((entry) => Boolean(entry.done));
  const activeEntries = filteredEntries.filter((entry) => !entry.done);
  const showCompleted = completedOpen || query.filters?.status === 'COMPLETED';
  const master = (
    <div className="list-picker" key="master">
      {taskLists.length > 0 && <button className={`list-picker-item ${!selected ? 'active' : ''}`} onClick={() => setSelected('')}><i style={{ background: 'var(--primary)' }} /><span><strong>All lists</strong><small>Show every task</small></span><em>{taskCount}</em></button>}
      {taskLists.map((list) => (
        <button
          className={`list-picker-item ${selected === list.id ? 'active' : ''}`}
          onClick={() => setSelected(list.id)}
          key={list.id}
        >
          <i style={{ background: list.color }} />
          <span>
            <strong>{list.name}</strong>
            <small>{list.description}</small>
          </span>
          <em>{list.count}</em>
        </button>
      ))}
    </div>
  );
  const detail = (
    <section className="selected-list" key="detail">
      <div className="selected-list-header">
        <div>
          <span className="list-heading">
            <i style={{ background: current.color }} />
            {current.name}
          </span>
          <p>{current.description}</p>
        </div>
        <div className="selected-list-header-actions" ref={menuRef}>
          <details className="list-query-popover">
            <summary className="icon-button" aria-label="Sort tasks"><ArrowDownWideNarrow size={17} /></summary>
            <label>Sort tasks<select aria-label="Sort tasks" value={query.sort ?? taskResource.query?.defaultSort ?? ''} onChange={(event) => setQuery({ ...query, sort: event.target.value })}>{(taskResource.query?.sortOptions ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          </details>
          <details className="list-query-popover">
            <summary className="icon-button" aria-label="Filter tasks"><Filter size={17} /></summary>
            <div className="list-filter-form">
              <label>Status<select aria-label="Filter task status" value={filterDraft} onChange={(event) => setFilterDraft(event.target.value)}><option value="">All tasks</option><option value="NEEDS-ACTION">To do</option><option value="IN-PROCESS">In progress</option><option value="COMPLETED">Completed</option></select></label>
              <button type="button" onClick={(event) => { setQuery({ ...query, filters: filterDraft ? { status: filterDraft } : {} }); event.currentTarget.closest('details')?.removeAttribute('open'); }}>Apply</button>
            </div>
          </details>
          <details className="list-options">
            <summary className="icon-button" aria-label="List options"><MoreHorizontal size={19} /></summary>
            <div className="list-options-menu">
              {!current.isProject && selected && <button type="button" onClick={() => void updateProject({ is_project: true })}>Make project</button>}
              {current.isProject && selected && <button type="button" onClick={() => void updateProject({ is_project: false })}>Turn off project mode</button>}
            </div>
          </details>
        </div>
      </div>
      {current.isProject && (
        <section className="project-overview" aria-label="Project overview">
          <div className="project-summary-bar">
            <div className="project-summary-meta">
              <span className="project-status-badge">{current.projectStatus ?? 'active'}</span>
              <span>
                {completedTasks}/{projectTasks.length} done ({projectProgress}%)
              </span>
              {current.targetDate && <span>Target {current.targetDate}</span>}
              <span>
                {upcomingDeadlines} upcoming · {overdueTasks} overdue
              </span>
              {current.homeUrl && (
                <a href={current.homeUrl} target="_blank" rel="noreferrer">
                  Project home
                </a>
              )}
            </div>
            <button
              type="button"
              className="project-summary-edit"
              aria-expanded={projectMetaOpen}
              onClick={() => setProjectMetaOpen((open) => !open)}
            >
              {projectMetaOpen ? 'Done' : 'Edit details'}
            </button>
          </div>
          {projectMetaOpen && (
            <div className="project-overview-fields">
              <label>
                Status
                <select
                  aria-label="Project status"
                  value={current.projectStatus ?? 'active'}
                  onChange={(event) => void updateProject({ project_status: event.target.value })}
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                </select>
              </label>
              <label>
                Project home
                <input
                  aria-label="Project home URL"
                  type="url"
                  defaultValue={current.homeUrl ?? ''}
                  placeholder="https://"
                  onBlur={(event) => {
                    if (event.target.value !== (current.homeUrl ?? ''))
                      void updateProject({ home_url: event.target.value });
                  }}
                />
              </label>
              <label>
                Target date
                <input
                  aria-label="Project target date"
                  type="date"
                  value={current.targetDate ?? ''}
                  onChange={(event) => void updateProject({ target_date: event.target.value })}
                />
              </label>
            </div>
          )}
        </section>
      )}
      {current.isProject && (
        <div className="project-view-toggle" role="group" aria-label="Project task view">
          <button
            type="button"
            aria-pressed={projectView === 'list'}
            onClick={() => {
              setProjectView('list');
              localStorage.setItem(`taskboard-project-view:${selected}`, 'list');
            }}
          ><List size={16} /> List</button>
          <button
            type="button"
            aria-pressed={projectView === 'board'}
            onClick={() => {
              setProjectView('board');
              localStorage.setItem(`taskboard-project-view:${selected}`, 'board');
            }}
          ><Kanban size={16} /> Board</button>
        </div>
      )}
      {current.isProject && projectView === 'board' ? (
        <div className="project-board" aria-label="Tasks by status">
          {([
            ['NEEDS-ACTION', 'Todo'],
            ['IN-PROCESS', 'In progress'],
            ['COMPLETED', 'Done'],
          ] as const).map(([status, label]) => (
            <section
              key={status}
              aria-label={label}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const moved = boardTasks.find((entry) => entry.id === event.dataTransfer.getData('text/taskboard-task'));
                if (moved && taskStatus(moved) !== status) {
                  const targetGroup = orderedTasks(status);
                  void Promise.all([
                    setTaskStatus(moved, status),
                    offlineCollection('todos').update(moved.id, { sort_order: targetGroup.length + 1 }),
                  ]);
                }
              }}
            >
              <h3>{label} ({boardTasks.filter((entry) => taskStatus(entry) === status).length})</h3>
              {orderedTasks(status).map((entry, index, items) => (
                <article
                  className="project-board-task"
                  key={entry.id}
                  draggable
                  onDragStart={(event) => event.dataTransfer.setData('text/taskboard-task', entry.id)}
                >
                  <button type="button" onClick={() => onEdit(entry)}>{entry.title}</button>
                  {entry.date && <small>{entry.date}</small>}
                  <select
                    aria-label={`Status for ${entry.title}`}
                    value={status}
                    onChange={(event) => void setTaskStatus(entry, event.target.value as typeof status)}
                  >
                    <option value="NEEDS-ACTION">Todo</option>
                    <option value="IN-PROCESS">In progress</option>
                    <option value="COMPLETED">Done</option>
                  </select>
                  <button type="button" aria-label={`Move ${entry.title} up`} disabled={index === 0} onClick={() => void reorderTask(entry, -1)}>↑</button>
                  <button type="button" aria-label={`Move ${entry.title} down`} disabled={index === items.length - 1} onClick={() => void reorderTask(entry, 1)}>↓</button>
                </article>
              ))}
            </section>
          ))}
        </div>
      ) : (
        <div className="list-entries-stack">
          {targetListId && (
            <div className="inline-task-add">
              <Plus size={18} />
              <input
                ref={inputRef}
                type="text"
                placeholder="Add a task..."
                aria-label="New task title"
                value={inlineTitle}
                onChange={(event) => {
                  setInlineTitle(event.target.value);
                  setInlineError('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void submitInline();
                  }
                }}
              />
              <button
                type="button"
                aria-label="Open full task form"
                title="Open full task form"
                onClick={() => {
                  onExpandAddTask?.({ title: inlineTitle, listId: targetListId });
                  setInlineTitle('');
                }}
              >
                <Maximize2 size={16} />
              </button>
              <button
                type="button"
                aria-label="Add task"
                title="Add task"
                disabled={!inlineTitle.trim() || inlineBusy}
                onClick={() => void submitInline()}
              >
                <CornerDownLeft size={16} />
              </button>
              {inlineError && <span role="alert">{inlineError}</span>}
            </div>
          )}
          {filteredEntries.length === 0 && !targetListId && <p className="upcoming-empty">No tasks match this view.</p>}
          {completedEntries.length > 0 && (
            <div className="completed-section">
              <button
                type="button"
                className="completed-toggle"
                aria-expanded={showCompleted}
                onClick={() => setCompletedOpen((open) => !open)}
              >
                {showCompleted ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <span>Completed</span>
                <em>{completedEntries.length}</em>
              </button>
              {showCompleted && (
                <div className="list-entries completed-entries">
                  {completedEntries.map((entry) => (
                    <EntryRow entry={entry} key={entry.id} onEdit={onEdit} onChanged={onChanged} />
                  ))}
                </div>
              )}
            </div>
          )}
          {activeEntries.length > 0 && (
            <div className="list-entries">
              {activeEntries.map((entry) => (
                <EntryRow entry={entry} key={entry.id} onEdit={onEdit} onChanged={onChanged} />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
  return (
    <>
      <MobileHeaderActions>
        <button
          type="button"
          className="rounded-md p-2 text-muted-foreground hover:bg-muted"
          aria-label="Add list"
          onClick={onAdd}
        >
          <Plus className="size-4" />
        </button>
      </MobileHeaderActions>
      <header className="page-header mobile-header-hidden">
        <h1>Lists</h1>
        <button className="button button-primary" onClick={onAdd}>
          <Plus size={17} /> Add list
        </button>
      </header>
      {renderLayout(taskboardLayout, {
        master: { kind: 'component', content: master },
        detail: { kind: 'component', content: detail },
      })}
    </>
  );
}
