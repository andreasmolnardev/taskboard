import { CheckSquare, Home, CalendarDays, List, Users, Search, Settings, Bell } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { defineFieldRenderer } from './lib/slopstack';
import type { FieldRendererProps } from './lib/slopstack';
import { useNavigate, useRouterState } from './router';
import { createPocketBaseAuthAdapter, createAuthenticationStore } from './lib/slopstack';
import { pb } from './api/pocketbase';
import { ApplicationShell } from './components/patterns/application-shell';
import { taskboardLayout } from './layouts/taskboard-layout';
import {
  defineApplication,
  defineShell,
  defineSettings,
  defineAction,
  createSlopstackRegistry,
} from './lib/slopstack';
import { taskResource, eventResource, listResource, calendarResource } from './resources/taskboard';
import { accentColors, entries, lists } from './data';
import { ColorPicker } from './components/color-picker';
import { NavigationLinks } from './components/patterns/navigation-links';
import { taskboardViews } from './route-definitions';
import { OfflineStatus } from './components/app/offline-status';

function TaskboardShell({ children }: { children: ReactNode }) {
  const [notificationCount, setNotificationCount] = useState(0);
  useEffect(() => {
    const updateCount = (event: Event) =>
      setNotificationCount(Number((event as CustomEvent<number>).detail) || 0);
    window.addEventListener('taskboard-notification-count', updateCount);
    return () => window.removeEventListener('taskboard-notification-count', updateCount);
  }, []);
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const activeId =
    pathname === '/calendar'
      ? 'calendar'
      : pathname === '/lists'
        ? 'lists'
        : pathname === '/people'
          ? 'people'
          : pathname === '/settings'
            ? 'settings'
            : pathname === '/search'
              ? 'search'
              : 'upcoming';
  const items = [
    { id: 'upcoming', label: 'Upcoming', icon: Home },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
    { id: 'lists', label: 'Lists', icon: List },
    { id: 'people', label: 'People', icon: Users },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];
  const mobileNavItems = items.filter((item) => item.id !== 'settings');
  const activeTitle = items.find((item) => item.id === activeId)?.label ?? 'Upcoming';
  const userRecord = pb.authStore.record;
  const profileInitial = String(userRecord?.name || userRecord?.email || 'U')
    .trim()
    .charAt(0)
    .toUpperCase();
  const onNavigate = (id: string) => {
    if (id === 'upcoming') void navigate({ to: '/' });
    else if (id === 'calendar') void navigate({ to: '/calendar', search: { month: undefined } });
    else if (id === 'lists') void navigate({ to: '/lists' });
    else if (id === 'people') void navigate({ to: '/people' });
    else if (id === 'search') void navigate({ to: '/search' });
    else if (id === 'settings') void navigate({ to: '/settings' });
  };
  return (
    <div className="pb-16 md:pb-0" data-taskboard-shell>
      <ApplicationShell
        brand={
          <span className="inline-flex items-center gap-2.5">
            <span className="relative inline-flex size-8 items-center justify-center rounded-[10px] bg-[var(--primary)] text-white">
              <CheckSquare className="size-5 shrink-0" aria-hidden="true" />
              <OfflineStatus />
            </span>
            <span className="hidden text-lg tracking-tight md:inline">Taskboard</span>
            <span className="text-[17px] font-semibold tracking-tight md:hidden">
              {activeTitle}
            </span>
          </span>
        }
        items={items}
        activeId={activeId}
        navigationStyle="sidebar"
        onNavigate={onNavigate}
        account={
          <div className="flex items-center gap-1">
            <div id="mobile-header-actions" className="flex items-center gap-1 md:hidden" />
            <button
              type="button"
              className="relative flex items-center gap-3 rounded-lg p-2 text-sm text-muted-foreground hover:bg-muted"
              aria-label={`Notifications${notificationCount ? `, ${notificationCount} active` : ''}`}
              onClick={() => window.dispatchEvent(new Event('taskboard-open-notifications'))}
            >
              <Bell className="size-4" />
              <span className="hidden md:inline">Notifications</span>
              {notificationCount > 0 && (
                <span className="absolute -right-1 -top-1 rounded-full bg-destructive px-1.5 text-[10px] leading-4 text-destructive-foreground">
                  {notificationCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              aria-label="Settings"
              aria-current={activeId === 'settings' ? 'page' : undefined}
              className={`ml-0.5 inline-flex size-8 items-center justify-center rounded-full border text-xs font-semibold transition-colors md:hidden ${
                activeId === 'settings'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-muted text-foreground hover:bg-accent'
              }`}
            >
              {profileInitial}
            </button>
          </div>
        }
      >
        {children}
      </ApplicationShell>
      <nav className="fixed inset-x-0 bottom-0 z-5 border-t bg-background/95 px-2 py-1 backdrop-blur md:hidden">
        <NavigationLinks
          items={mobileNavItems}
          activeId={activeId}
          layout="bottom"
          label="Primary navigation"
          onNavigate={onNavigate}
        />
      </nav>
    </div>
  );
}

function TaskboardColorField({ field, value, disabled, onChange }: FieldRendererProps) {
  return (
    <ColorPicker
      value={String(value || accentColors[0].value)}
      disabled={disabled}
      onChange={onChange}
      align="start"
      ariaLabel={field.label}
    />
  );
}

export const taskboardColorField = defineFieldRenderer({
  id: 'taskboard-color',
  label: 'Taskboard color picker',
  component: TaskboardColorField,
});

export const taskboardSettings = defineSettings({
  id: 'taskboard-preferences',
  label: 'Taskboard preferences',
  scope: 'user',
  fields: [
    {
      name: 'weekStart',
      label: 'Week starts on',
      kind: 'select',
      options: [
        { label: 'Sunday', value: 'sunday' },
        { label: 'Monday', value: 'monday' },
      ],
    },
    { name: 'accentColor', label: 'Accent color', kind: 'text' },
    {
      name: 'fontSize',
      label: 'Font size',
      kind: 'select',
      options: [
        { label: 'Small', value: 'small' },
        { label: 'Medium', value: 'medium' },
        { label: 'Large', value: 'large' },
      ],
    },
  ],
  defaults: {
    weekStart: 'sunday' as 'sunday' | 'monday',
    accentColor: '#2f6f63' as string,
    fontSize: 'medium' as 'small' | 'medium' | 'large',
  },
});

export const taskboardShell = defineShell({
  id: 'taskboard-shell',
  label: 'Taskboard navigation',
  navigation: [
    { id: 'upcoming', label: 'Upcoming', view: 'upcoming', icon: Home },
    { id: 'calendar', label: 'Calendar', view: 'calendar', icon: CalendarDays },
    { id: 'lists', label: 'Lists', view: 'lists', icon: List },
    { id: 'people', label: 'People', view: 'people', icon: Users },
    { id: 'search', label: 'Search', view: 'search', icon: Search },
    { id: 'settings', label: 'Settings', view: 'settings', icon: Settings },
  ],
  navigationStyles: ['rail', 'bottom'],
  component: TaskboardShell,
});

export const createTaskAction = defineAction({
  id: 'create-task',
  label: 'Create task',
  description: 'Open the Taskboard task composer.',
  keywords: ['new', 'todo'],
  access: { authenticated: true },
  execute: () =>
    window.dispatchEvent(new CustomEvent('taskboard-create', { detail: { type: 'task' } })),
  messages: { success: 'Task composer opened.' },
});

export const taskboardSearchProvider = {
  id: 'taskboard-local',
  label: 'Taskboard local search',
  minQueryLength: 1,
  async search(query: string, signal?: AbortSignal) {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return [];
    if (signal?.aborted) return [];
    const entryResults = entries
      .filter((entry) =>
        `${entry.title} ${entry.description} ${entry.list}`.toLocaleLowerCase().includes(needle),
      )
      .map((entry) => ({
        id: entry.id,
        title: entry.title,
        description: `${entry.type} · ${entry.list}${entry.description ? ` — ${entry.description}` : ''}`,
        keywords: [entry.type, entry.list],
      }));
    const containerResults = lists
      .filter((container) =>
        `${container.name} ${container.description}`.toLocaleLowerCase().includes(needle),
      )
      .map((container) => ({
        id: container.id,
        title: container.name,
        description: `${container.kind} · ${container.description}`,
        keywords: [container.kind],
      }));
    return [...entryResults, ...containerResults];
  },
};

const pocketBaseAuth = createPocketBaseAuthAdapter(pb);

export const taskboardAuth = createAuthenticationStore({
  ...pocketBaseAuth,
  async getSession() {
    const session = await pocketBaseAuth.getSession();
    if (!import.meta.env.DEV) return session;
    if (session?.user.email === 'guest@taskboard.local') return session;

    const response = await fetch('/api/auth/guest', { method: 'POST' });
    if (!response.ok) {
      throw new Error(`Could not sign in to the development account (HTTP ${response.status}).`);
    }

    const result = (await response.json()) as {
      token: string;
      record: Parameters<typeof pb.authStore.save>[1];
    };
    pb.authStore.save(result.token, result.record);
    return pocketBaseAuth.getSession();
  },
});

export const taskboardApplication = defineApplication({
  id: 'taskboard',
  name: 'Taskboard',
  backend: { provider: 'pocketbase', capabilities: { database: true, realtime: true } },
  authentication: {
    provider: 'pocketbase',
    enforcement: 'pocketbase-rules',
    routes: { signIn: '/auth/login' },
  },
  shell: taskboardShell,
  resources: [taskResource, eventResource, listResource, calendarResource],
  views: taskboardViews,
  layouts: [taskboardLayout],
  settings: [taskboardSettings],
  fieldRenderers: [taskboardColorField],
  searchProviders: [taskboardSearchProvider],
  actions: [createTaskAction],
});

export const taskboardRegistry = createSlopstackRegistry(taskboardApplication).registry;
