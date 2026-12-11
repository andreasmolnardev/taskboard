import { offlineCollection } from '../../offline';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CalendarDays,
  Copy,
  ChevronRight,
  Database,
  Download,
  Monitor,
  Moon,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { apiBaseUrl, apiFetch } from '../../api/client';
import { pb } from '../../api/pocketbase';
import {
  clearCustomTheme,
  parseCustomTheme,
  readCustomTheme,
  saveCustomTheme,
  type CustomTheme,
} from '../../theme';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';
import { createSettingsStore, useSettings } from '../../lib/slopstack';
import { taskboardSettings } from '../../application';
import { ContainerManager, type ManagedContainer } from '../container-manager';
import { ColorPicker } from '../color-picker';
import {
  accentColors,
  fontSizes,
  getActiveContainers,
  getActiveDefaultListId,
  setDefaultListId,
  getWeekStart,
  lists,
  weekStartStorageKey,
  type FontSize,
  type WeekStart,
} from '../../data';

type SettingsSection = 'appearance' | 'account' | 'calendar' | 'integrations' | 'dev';
type AccountModal = 'email' | 'password' | 'delete' | null;
type SsoProvider = { name: string; displayName: string };
type LinkedSsoAccount = { id: string; provider: string };
const settingsSections: SettingsSection[] = import.meta.env.DEV
  ? ['appearance', 'account', 'calendar', 'integrations', 'dev']
  : ['appearance', 'account', 'calendar', 'integrations'];

export function SettingsTab({ onChanged }: { onChanged?: () => void }) {
  const { theme, setTheme } = useTheme();
  const userId = pb.authStore.record?.id ?? 'anonymous';
  const [defaultListId, setDefaultList] = useState(() => getActiveDefaultListId(userId, lists));
  const settingsStore = useMemo(
    () =>
      createSettingsStore(taskboardSettings, {
        async load() {
          return {
            weekStart: getWeekStart(),
            accentColor:
              localStorage.getItem(`taskboard-accent-${userId}`) ?? accentColors[0].value,
            fontSize: fontSizes.some(
              (option) => option.value === localStorage.getItem(`taskboard-font-size-${userId}`),
            )
              ? (localStorage.getItem(`taskboard-font-size-${userId}`) as FontSize)
              : 'medium',
          };
        },
        async save(value) {
          localStorage.setItem(weekStartStorageKey, String(value.weekStart));
          localStorage.setItem(`taskboard-accent-${userId}`, String(value.accentColor));
          localStorage.setItem(`taskboard-font-size-${userId}`, String(value.fontSize));
        },
      }),
    [userId],
  );
  const settingsSnapshot = useSettings(settingsStore);
  useEffect(() => {
    void settingsStore.load();
  }, [settingsStore]);
  const accentStorageKey = `taskboard-accent-${userId}`;
  const fontSizeStorageKey = `taskboard-font-size-${userId}`;
  const [accentColor, setAccentColor] = useState(
    () => localStorage.getItem(accentStorageKey) ?? accentColors[0].value,
  );
  const [customTheme, setCustomTheme] = useState<CustomTheme | null>(readCustomTheme);
  const [themeImportError, setThemeImportError] = useState('');
  const [themeText, setThemeText] = useState('');
  const [themePasteOpen, setThemePasteOpen] = useState(false);
  const [fontSize, setFontSize] = useState<FontSize>(() => {
    const storedSize = localStorage.getItem(fontSizeStorageKey);
    return fontSizes.some((option) => option.value === storedSize)
      ? (storedSize as FontSize)
      : 'medium';
  });
  const [importedCalendars, setImportedCalendars] = useState<string[]>([]);
  const [calendarIOError, setCalendarIOError] = useState('');
  const [calendarIOBusy, setCalendarIOBusy] = useState(false);
  const [calDavModalOpen, setCalDavModalOpen] = useState(false);
  const [calDavModalStep, setCalDavModalStep] = useState<'select' | 'add' | 'map'>('add');
  const [calDavAccounts, setCalDavAccounts] = useState<
    Array<{ id: string; name: string; url: string; username: string; hasPassword: boolean }>
  >([]);
  const [calDavEncryptionConfigured, setCalDavEncryptionConfigured] = useState(true);
  const [calDavActiveAccountId, setCalDavActiveAccountId] = useState('');
  const [calDavSource, setCalDavSource] = useState('');
  const [calDavUsername, setCalDavUsername] = useState('');
  const [calDavPassword, setCalDavPassword] = useState('');
  const [calDavSaveAccount, setCalDavSaveAccount] = useState(true);
  const [calDavAccountName, setCalDavAccountName] = useState('');
  const [calDavDiscovered, setCalDavDiscovered] = useState<
    Array<{
      url: string;
      name: string;
      color?: string;
      supportsEvents: boolean;
      supportsTodos: boolean;
      selected: boolean;
      eventTarget: string;
      todoTarget: string;
    }>
  >([]);
  const [weekStart, setWeekStart] = useState<WeekStart>(getWeekStart);
  const [appPasswords, setAppPasswords] = useState<{ id: string; name: string }[]>([]);
  const [newPasswordName, setNewPasswordName] = useState('CalDAV');
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [appPasswordBusy, setAppPasswordBusy] = useState(false);
  const [appPasswordError, setAppPasswordError] = useState('');
  const [apiTokens, setApiTokens] = useState<{ id: string; name: string; created: string }[]>([]);
  const [apiTokenName, setApiTokenName] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [apiTokenError, setApiTokenError] = useState('');
  const [apiTokenBusy, setApiTokenBusy] = useState(false);
  const [mcpClients, setMcpClients] = useState<{ id: string; created: string; sessions: number }[]>([]);
  const [mcpClientError, setMcpClientError] = useState('');
  const [mcpClientBusy, setMcpClientBusy] = useState('');
  const [mcpRedirectUri, setMcpRedirectUri] = useState('');
  const [newMcpClientId, setNewMcpClientId] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState('');
  const [emailError, setEmailError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [accountModal, setAccountModal] = useState<AccountModal>(null);
  const [ssoProviders, setSsoProviders] = useState<SsoProvider[]>([]);
  const [linkedSsoAccounts, setLinkedSsoAccounts] = useState<LinkedSsoAccount[]>([]);
  const [ssoBusy, setSsoBusy] = useState<string | null>(null);
  const [ssoError, setSsoError] = useState('');
  const [ssoLinkPassword, setSsoLinkPassword] = useState('');
  const [ssoRecoveryMessage, setSsoRecoveryMessage] = useState('');
  const [activeSection, setActiveSection] = useState<SettingsSection>('appearance');
  const [devSeedBusy, setDevSeedBusy] = useState(false);
  const [devSeedMessage, setDevSeedMessage] = useState('');
  const [devSeedError, setDevSeedError] = useState('');
  const visibilityStorageKey = `taskboard-hidden-containers-${userId}`;
  const [hiddenContainerIds, setHiddenContainerIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(visibilityStorageKey) ?? '[]') as string[];
    } catch {
      return [];
    }
  });
  const carddavBaseUrl = `${apiBaseUrl}/carddav`;
  const caldavBaseUrl = `${apiBaseUrl}/caldav/`;

  useEffect(() => {
    const updateCustomTheme = () => setCustomTheme(readCustomTheme());
    window.addEventListener('taskboard-custom-theme-change', updateCustomTheme);
    return () => window.removeEventListener('taskboard-custom-theme-change', updateCustomTheme);
  }, []);

  useEffect(() => {
    void apiFetch('/api/auth/api-tokens', { headers: { Authorization: `Bearer ${pb.authStore.token}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return (await response.json()) as { id: string; name: string; created: string }[];
      })
      .then(setApiTokens)
      .catch(() => setApiTokenError('Could not load API tokens.'));
  }, []);

  useEffect(() => {
    void apiFetch('/api/mcp/clients', { headers: { Authorization: `Bearer ${pb.authStore.token}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return (await response.json()) as { id: string; created: string; sessions: number }[];
      })
      .then(setMcpClients)
      .catch(() => setMcpClientError('Could not load authorized MCP clients.'));
  }, []);

  useEffect(() => {
    if (!customTheme) document.documentElement.style.setProperty('--primary', accentColor);
    localStorage.setItem(accentStorageKey, accentColor);
  }, [accentColor, accentStorageKey, customTheme]);

  useEffect(() => {
    const selectedSize = fontSizes.find((option) => option.value === fontSize) ?? fontSizes[1];
    document.documentElement.style.setProperty('--app-font-size', selectedSize.size);
    localStorage.setItem(fontSizeStorageKey, fontSize);
  }, [fontSize, fontSizeStorageKey]);

  useEffect(() => {
    void apiFetch('/api/auth/app-passwords', {
      headers: { Authorization: `Bearer ${pb.authStore.token}` },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return (await response.json()) as { id: string; name: string }[];
      })
      .then(setAppPasswords)
      .catch(() => setAppPasswordError('Could not load app passwords.'));
  }, []);

  const loadSsoAccounts = async () => {
    const userId = pb.authStore.record?.id;
    if (!userId) return;
    const [methods, accounts] = await Promise.all([
      pb.collection('users').listAuthMethods(),
      pb.collection('users').listExternalAuths(userId),
    ]);
    setSsoProviders(
      methods.oauth2.enabled
        ? methods.oauth2.providers.map(({ name, displayName }) => ({ name, displayName }))
        : [],
    );
    setLinkedSsoAccounts(accounts.map(({ id, provider }) => ({ id, provider })));
  };

  useEffect(() => {
    void loadSsoAccounts().catch(() => {
      setSsoProviders([]);
      setSsoError('Could not load SSO accounts.');
    });
  }, []);

  const linkSso = async (provider: SsoProvider) => {
    setSsoBusy(provider.name);
    setSsoError('');
    try {
      const { intent } = await pb.send('/api/me/sso/link-intent', {
        method: 'POST',
        body: { password: ssoLinkPassword },
      }) as { intent: string };
      await pb.collection('users').authWithOAuth2({
        provider: provider.name,
        headers: { 'X-Taskboard-Link-Intent': intent },
      });
      setSsoLinkPassword('');
      await loadSsoAccounts();
    } catch {
      setSsoError(`Could not link ${provider.displayName}. Try again.`);
    } finally {
      setSsoBusy(null);
    }
  };

  const unlinkSso = async (provider: SsoProvider) => {
    if (linkedSsoAccounts.length <= 1) {
      setSsoError('Keep at least one connected sign-in method.');
      return;
    }
    const userId = pb.authStore.record?.id;
    if (!userId) return;
    setSsoBusy(provider.name);
    setSsoError('');
    try {
      await pb.collection('users').unlinkExternalAuth(userId, provider.name);
      setLinkedSsoAccounts((accounts) =>
        accounts.filter((account) => account.provider !== provider.name),
      );
    } catch {
      setSsoError(`Could not unlink ${provider.displayName}. Try again.`);
    } finally {
      setSsoBusy(null);
    }
  };

  const sendSsoPasswordRecovery = async () => {
    const email = String(pb.authStore.record?.email ?? '').trim();
    if (!email) {
      setSsoError('This account has no email address for password recovery.');
      return;
    }
    setSsoError('');
    setSsoRecoveryMessage('');
    try {
      await pb.collection('users').requestPasswordReset(email);
      setSsoRecoveryMessage('Check your email for a link to set or reset your password.');
    } catch {
      setSsoError('Could not send a password recovery email.');
    }
  };

  const createAppPassword = async () => {
    setAppPasswordBusy(true);
    setAppPasswordError('');
    setNewPassword(null);
    try {
      const response = await apiFetch('/api/auth/app-passwords', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${pb.authStore.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: newPasswordName }),
      });
      if (!response.ok) throw new Error();
      const created = (await response.json()) as { id: string; name: string; secret: string };
      setAppPasswords((current) => [{ id: created.id, name: created.name }, ...current]);
      setNewPassword(created.secret);
    } catch {
      setAppPasswordError('Could not create app password.');
    } finally {
      setAppPasswordBusy(false);
    }
  };

  const createApiToken = async () => {
    setApiTokenBusy(true);
    setApiTokenError('');
    try {
      const response = await apiFetch('/api/auth/api-tokens', {
        method: 'POST',
        headers: { Authorization: `Bearer ${pb.authStore.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: apiTokenName }),
      });
      if (!response.ok) throw new Error();
      const created = (await response.json()) as { id: string; name: string; token: string; created: string };
      setApiTokens((tokens) => [created, ...tokens]);
      setApiToken(created.token);
      setApiTokenName('');
    } catch {
      setApiTokenError('Could not create an API token.');
    } finally {
      setApiTokenBusy(false);
    }
  };

  const revokeApiToken = async (id: string) => {
    const response = await apiFetch(`/api/auth/api-tokens/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${pb.authStore.token}` } });
    if (response.ok) setApiTokens((tokens) => tokens.filter((token) => token.id !== id));
    else setApiTokenError('Could not revoke this API token.');
  };

  const createMcpClient = async () => {
    setMcpClientError('');
    setNewMcpClientId('');
    try {
      const response = await apiFetch('/oauth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ redirect_uris: [mcpRedirectUri.trim()] }),
      });
      if (!response.ok) throw new Error();
      const client = (await response.json()) as { client_id: string };
      setNewMcpClientId(client.client_id);
    } catch {
      setMcpClientError('Could not register the MCP client. Use an HTTPS callback URL or localhost for development.');
    }
  };

  const revokeAppPassword = async (id: string) => {
    setAppPasswordError('');
    try {
      const response = await apiFetch(`/api/auth/app-passwords/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${pb.authStore.token}` },
      });
      if (!response.ok) throw new Error();
      setAppPasswords((current) => current.filter((password) => password.id !== id));
    } catch {
      setAppPasswordError('Could not revoke app password.');
    }
  };

  const requestEmailChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = newEmail.trim();
    const currentEmail = String(pb.authStore.record?.email ?? '');
    setEmailBusy(true);
    setEmailMessage('');
    setEmailError('');
    try {
      if (email.toLowerCase() === currentEmail.toLowerCase()) {
        throw new Error('That is already your current email address.');
      }
      await pb.collection('users').requestEmailChange(email);
      setNewEmail('');
      setEmailMessage('Check your new email address for a confirmation link.');
    } catch (error) {
      setEmailError(
        error instanceof Error && error.message
          ? error.message
          : 'Could not request an email change. Check the address and try again.',
      );
    } finally {
      setEmailBusy(false);
    }
  };

  const exportAccount = async () => {
    try {
      const response = await apiFetch('/api/account/export', {
        headers: { Authorization: `Bearer ${pb.authStore.token}` },
      });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'taskboard-account-export.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDeleteError('Could not export account data. Try again.');
    }
  };

  const deleteAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDeleteBusy(true);
    setDeleteError('');
    try {
      const response = await apiFetch('/api/account/delete', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${pb.authStore.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ confirmEmail: deleteConfirmation }),
      });
      if (!response.ok) throw new Error();
      const userId = pb.authStore.record?.id;
      if (userId) {
        localStorage.removeItem(`taskboard-accent-${userId}`);
        localStorage.removeItem(`taskboard-font-size-${userId}`);
        localStorage.removeItem(`taskboard-hidden-containers-${userId}`);
      }
      pb.authStore.clear();
      window.location.assign('/auth/login');
    } catch {
      setDeleteError('Could not delete the account. Check the email and try again.');
      setDeleteBusy(false);
    }
  };

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordBusy(true);
    setPasswordMessage('');
    setPasswordError('');
    try {
      if (password !== passwordConfirmation) {
        throw new Error('New passwords do not match.');
      }
      const record = pb.authStore.record;
      const email = String(record?.email ?? '');
      if (!record?.id || !email) throw new Error('Your session has expired. Please sign in again.');
      await pb.collection('users').update(record.id, {
        oldPassword: currentPassword,
        password,
        passwordConfirm: passwordConfirmation,
      });
      try {
        await pb.collection('users').authWithPassword(email, password);
      } catch {
        pb.authStore.clear();
        return;
      }
      setCurrentPassword('');
      setPassword('');
      setPasswordConfirmation('');
      setPasswordMessage('Your password has been changed.');
    } catch (error) {
      setPasswordError(
        error instanceof Error && error.message
          ? error.message
          : 'Could not change your password. Check your current password and try again.',
      );
    } finally {
      setPasswordBusy(false);
    }
  };

  const applyThemeText = (text: string) => {
    setThemeImportError('');
    try {
      const imported = parseCustomTheme(JSON.parse(text));
      if (!imported) throw new Error('invalid theme');
      saveCustomTheme(imported);
      setCustomTheme(imported);
      setTheme(imported.appearance);
      setThemeText('');
      setThemePasteOpen(false);
    } catch {
      setThemeImportError('That is not a valid Taskboard theme.');
    }
  };

  const handleThemeImport = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => applyThemeText(String(reader.result));
    reader.onerror = () => setThemeImportError('Could not read that theme file.');
    reader.readAsText(file);
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    const activeContainers = getActiveContainers(lists);
    const calendar = activeContainers.find((container) => container.kind === 'calendar');
    event.target.value = '';
    if (!calendar || files.length === 0) return;
    setCalendarIOBusy(true);
    setCalendarIOError('');
    try {
      const results: string[] = [];
      for (const file of files) {
        const form = new FormData();
        form.append('calendar', calendar.id);
        const list = activeContainers.find((container) => container.kind === 'list');
        if (list) form.append('list', list.id);
        form.append('file', file);
        const response = await apiFetch('/api/calendars/import', {
          method: 'POST',
          headers: { Authorization: `Bearer ${pb.authStore.token}` },
          body: form,
        });
        if (!response.ok) throw new Error(`Could not import ${file.name}.`);
        const result = (await response.json()) as { imported: number };
        results.push(`${file.name}: ${result.imported} event${result.imported === 1 ? '' : 's'}`);
      }
      setImportedCalendars((current) => [...results, ...current]);
      onChanged?.();
    } catch (error) {
      setCalendarIOError(error instanceof Error ? error.message : 'Could not import calendar.');
    } finally {
      setCalendarIOBusy(false);
    }
  };

  const loadCalDavAccounts = async () => {
    const response = await apiFetch('/api/calendars/caldav/accounts', {
      headers: { Authorization: `Bearer ${pb.authStore.token}` },
    });
    if (!response.ok) return [];
    const result = (await response.json()) as {
      accounts?: Array<{ id: string; name: string; url: string; username: string; hasPassword: boolean }>;
      encryptionConfigured?: boolean;
    };
    const next = result.accounts ?? [];
    setCalDavAccounts(next);
    setCalDavEncryptionConfigured(result.encryptionConfigured ?? true);
    return next;
  };

  const openCalDavModal = async () => {
    setCalendarIOError('');
    setCalDavDiscovered([]);
    setCalDavActiveAccountId('');
    setCalDavModalOpen(true);
    setCalendarIOBusy(true);
    try {
      const existing = await loadCalDavAccounts();
      setCalDavModalStep(existing.length > 0 ? 'select' : 'add');
    } catch {
      setCalDavModalStep('add');
    } finally {
      setCalendarIOBusy(false);
    }
  };

  const deleteSavedCalDavAccount = async (id: string) => {
    setCalendarIOBusy(true);
    setCalendarIOError('');
    try {
      const response = await apiFetch(`/api/calendars/caldav/accounts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${pb.authStore.token}` },
      });
      if (!response.ok) throw new Error('Could not delete saved CalDAV account.');
      const next = calDavAccounts.filter((acc) => acc.id !== id);
      setCalDavAccounts(next);
      if (next.length === 0) setCalDavModalStep('add');
    } catch (error) {
      setCalendarIOError(error instanceof Error ? error.message : 'Could not delete account.');
    } finally {
      setCalendarIOBusy(false);
    }
  };

  const discoverWithPayload = async (payload: Record<string, unknown>) => {
    setCalendarIOBusy(true);
    setCalendarIOError('');
    try {
      const response = await apiFetch('/api/calendars/caldav/discover', {
        method: 'POST',
        headers: { Authorization: `Bearer ${pb.authStore.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as {
        accountId?: string;
        calendars?: Array<{
          url: string;
          name: string;
          color?: string;
          supportsEvents: boolean;
          supportsTodos: boolean;
        }>;
        message?: string;
      };
      if (!response.ok) throw new Error(result.message ?? 'Could not discover calendars from that CalDAV server.');
      if (result.accountId) {
        setCalDavActiveAccountId(result.accountId);
        void loadCalDavAccounts();
      }
      const discovered = (result.calendars ?? []).map((cal) => ({
        ...cal,
        selected: true,
        eventTarget: cal.supportsEvents ? '__new__' : '__skip__',
        todoTarget: cal.supportsTodos ? '__new__' : '__skip__',
      }));
      setCalDavDiscovered(discovered);
      setCalDavModalStep('map');
    } catch (error) {
      setCalendarIOError(error instanceof Error ? error.message : 'Could not discover CalDAV calendars.');
    } finally {
      setCalendarIOBusy(false);
    }
  };

  const handleCalDavDiscover = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCalDavActiveAccountId('');
    await discoverWithPayload({
      url: calDavSource,
      username: calDavUsername,
      password: calDavPassword,
      saveAccount: calDavSaveAccount,
      accountName: calDavAccountName,
    });
  };

  const handleCalDavImport = async () => {
    const selectedSources = calDavDiscovered
      .filter((item) => item.selected && (item.eventTarget !== '__skip__' || item.todoTarget !== '__skip__'))
      .map((item) => ({
        url: item.url,
        name: item.name,
        events:
          item.eventTarget === '__skip__'
            ? undefined
            : item.eventTarget === '__new__'
              ? { createName: item.name, color: item.color }
              : { targetId: item.eventTarget },
        todos:
          item.todoTarget === '__skip__'
            ? undefined
            : item.todoTarget === '__new__'
              ? { createName: item.name, color: item.color }
              : { targetId: item.todoTarget },
      }));
    if (selectedSources.length === 0) {
      setCalendarIOError('Select at least one calendar and target to import.');
      return;
    }
    setCalendarIOBusy(true);
    setCalendarIOError('');
    try {
      const response = await apiFetch('/api/calendars/import-caldav', {
        method: 'POST',
        headers: { Authorization: `Bearer ${pb.authStore.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(
          calDavActiveAccountId
            ? { accountId: calDavActiveAccountId, sources: selectedSources }
            : { username: calDavUsername, password: calDavPassword, sources: selectedSources },
        ),
      });
      const result = (await response.json()) as {
        results?: Array<{
          name: string;
          eventsImported: number;
          todosImported: number;
          error?: string;
        }>;
        message?: string;
      };
      if (!response.ok) throw new Error(result.message ?? 'Could not import from that CalDAV server.');
      const summaries = (result.results ?? []).map((entry) => {
        if (entry.error) return `${entry.name}: ${entry.error}`;
        const parts: string[] = [];
        if (entry.eventsImported > 0) {
          parts.push(`${entry.eventsImported} event${entry.eventsImported === 1 ? '' : 's'}`);
        }
        if (entry.todosImported > 0) {
          parts.push(`${entry.todosImported} task${entry.todosImported === 1 ? '' : 's'}`);
        }
        return `${entry.name}: ${parts.length > 0 ? parts.join(', ') : '0 items'}`;
      });
      setImportedCalendars((current) => [...summaries, ...current]);
      setCalDavPassword('');
      setCalDavDiscovered([]);
      setCalDavModalOpen(false);
      onChanged?.();
    } catch (error) {
      setCalendarIOError(error instanceof Error ? error.message : 'Could not import from CalDAV.');
    } finally {
      setCalendarIOBusy(false);
    }
  };

  const managedContainers: ManagedContainer[] = lists.map((container) => ({
    ...container,
    visible: !hiddenContainerIds.includes(container.id),
  }));
  const updateContainer = async (
    container: ManagedContainer,
    changes: Pick<ManagedContainer, 'name' | 'color' | 'description'>,
  ) => {
    await offlineCollection(container.kind === 'list' ? 'lists' : 'calendars').update(
      container.id,
      changes,
    );
    onChanged?.();
  };
  const setContainerVisible = (_container: ManagedContainer, visible: boolean) => {
    const next = visible
      ? hiddenContainerIds.filter((id) => id !== _container.id)
      : [...new Set([...hiddenContainerIds, _container.id])];
    setHiddenContainerIds(next);
    localStorage.setItem(visibilityStorageKey, JSON.stringify(next));
    onChanged?.();
  };
  const setContainerArchived = async (container: ManagedContainer, archived: boolean) => {
    await offlineCollection(container.kind === 'list' ? 'lists' : 'calendars').update(
      container.id,
      { archived },
    );
    const next = archived
      ? [...new Set([...hiddenContainerIds, container.id])]
      : hiddenContainerIds.filter((id) => id !== container.id);
    setHiddenContainerIds(next);
    localStorage.setItem(visibilityStorageKey, JSON.stringify(next));
    onChanged?.();
  };
  const removeContainer = async (container: ManagedContainer, action: 'delete' | 'archive') => {
    if (action === 'archive') {
      await setContainerArchived(container, true);
      return;
    }
    await offlineCollection(container.kind === 'list' ? 'lists' : 'calendars').delete(container.id);
    onChanged?.();
  };

  const loadDevDefaults = async () => {
    if (!import.meta.env.DEV || devSeedBusy) return;
    const owner = pb.authStore.record?.id;
    if (!owner) return;
    setDevSeedBusy(true);
    setDevSeedMessage('');
    setDevSeedError('');
    try {
      const findOrCreate = async (
        collection: string,
        name: string,
        values: Record<string, unknown>,
      ) => {
        const records = await pb
          .collection(collection)
          .getFullList<{ id: string; name?: string; title?: string }>({
            filter: `owner = "${owner}"`,
          });
        const existing = records.find((record) => (record.name ?? record.title) === name);
        if (existing) return existing;
        return pb.collection(collection).create(values);
      };
      const devList = await findOrCreate('lists', 'Dev Tasks', {
        owner,
        name: 'Dev Tasks',
        description: 'Tasks loaded by the development data tool.',
        color: '#87c4a8',
      });
      const devListTwo = await findOrCreate('lists', 'Dev Errands', {
        owner,
        name: 'Dev Errands',
        description: 'More sample tasks for development.',
        color: '#c66b32',
      });
      const devCalendar = await findOrCreate('calendars', 'Dev Events', {
        owner,
        name: 'Dev Events',
        description: 'Events loaded by the development data tool.',
        color: '#3b6ea8',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      const devCalendarTwo = await findOrCreate('calendars', 'Dev Plans', {
        owner,
        name: 'Dev Plans',
        description: 'More sample events for development.',
        color: '#7657a8',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      const addressBook = await findOrCreate('address_books', 'Dev Contacts', {
        owner,
        name: 'Dev Contacts',
        description: 'Contacts loaded by the development data tool.',
        color: '#7657a8',
      });

      const contacts = [
        ['Ada Lovelace', 'ada@example.test', '+1 555 0101'],
        ['Grace Hopper', 'grace@example.test', '+1 555 0102'],
        ['Linus Torvalds', 'linus@example.test', '+1 555 0103'],
        ['Margaret Hamilton', 'margaret@example.test', '+1 555 0104'],
      ];
      const existingContacts = await pb
        .collection('contacts')
        .getFullList<{ formatted_name: string }>({
          filter: `owner = "${owner}"`,
        });
      for (const [formattedName, email, phone] of contacts) {
        if (existingContacts.some((contact) => contact.formatted_name === formattedName)) continue;
        await pb.collection('contacts').create({
          owner,
          address_book: addressBook.id,
          uid: crypto.randomUUID(),
          formatted_name: formattedName,
          given_name: formattedName.split(' ')[0],
          family_name: formattedName.split(' ').slice(1).join(' '),
          email,
          phone,
        });
      }

      const existingEvents = await pb
        .collection('events')
        .getFullList<{ title: string }>({ filter: `owner = "${owner}"` });
      const existingTodos = await pb
        .collection('todos')
        .getFullList<{ title: string }>({ filter: `owner = "${owner}"` });
      const start = new Date();
      start.setDate(start.getDate() + 1);
      start.setHours(9, 0, 0, 0);
      for (let index = 0; index < 10; index += 1) {
        const date = new Date(start);
        date.setDate(start.getDate() + index * 2);
        const iso = date.toISOString();
        const title = `Dev ${index % 2 === 0 ? 'event' : 'todo'} ${index + 1}`;
        if (index % 2 === 0) {
          if (existingEvents.some((event) => event.title === title)) continue;
          const end = new Date(date.getTime() + 60 * 60 * 1000);
          await pb.collection('events').create({
            owner,
            title,
            description: 'Sample event loaded by the development data tool.',
            uid: crypto.randomUUID(),
            dtstamp: new Date().toISOString(),
            start_date: iso,
            start_local: iso.slice(0, 16),
            end_date: end.toISOString(),
            end_local: end.toISOString().slice(0, 16),
            calendar: index % 4 === 0 ? devCalendar.id : devCalendarTwo.id,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            time_mode: 'zoned',
          });
        } else {
          if (existingTodos.some((todo) => todo.title === title)) continue;
          await pb.collection('todos').create({
            owner,
            title,
            description: 'Sample todo loaded by the development data tool.',
            uid: crypto.randomUUID(),
            dtstamp: new Date().toISOString(),
            start_date: iso,
            due_date: iso,
            start_local: iso.slice(0, 16),
            due_local: iso.slice(0, 16),
            list: index % 4 === 1 ? devList.id : devListTwo.id,
            completed: false,
            status: 'NEEDS-ACTION',
            time_mode: 'zoned',
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          });
        }
      }
      setDevSeedMessage('Defaults loaded for the next three weeks.');
      onChanged?.();
    } catch {
      setDevSeedError('Could not load development defaults.');
    } finally {
      setDevSeedBusy(false);
    }
  };

  const exportCalendar = async (id: string, name: string) => {
    setCalendarIOBusy(true);
    setCalendarIOError('');
    try {
      const response = await apiFetch(`/api/calendars/${id}/export.ics`, {
        headers: { Authorization: `Bearer ${pb.authStore.token}` },
      });
      if (!response.ok) throw new Error(`Could not export ${name}.`);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `${name}.ics`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setCalendarIOError(error instanceof Error ? error.message : 'Could not export calendar.');
    } finally {
      setCalendarIOBusy(false);
    }
  };

  const selectBuiltInTheme = (nextTheme: 'light' | 'dark' | 'system') => {
    if (customTheme) {
      clearCustomTheme();
      setCustomTheme(null);
    }
    setTheme(nextTheme);
  };

  const revokeMCPClient = async (id: string) => {
    setMcpClientBusy(id);
    setMcpClientError('');
    try {
      const response = await apiFetch(`/api/mcp/clients/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${pb.authStore.token}` },
      });
      if (!response.ok) throw new Error();
      setMcpClients((current) => current.filter((client) => client.id !== id));
    } catch {
      setMcpClientError('Could not revoke this MCP client.');
    } finally {
      setMcpClientBusy('');
    }
  };

  return (
    <>
      <header
        className="page-header"
        aria-busy={settingsSnapshot.status === 'loading' || settingsSnapshot.status === 'saving'}
      >
        <h1>Settings</h1>
      </header>
      <Tabs
        value={activeSection}
        onValueChange={(value) => setActiveSection(value as SettingsSection)}
        className="settings-tabs"
      >
        <TabsList className="create-tabs-list settings-tabs-list">
          <span
            className="create-tabs-track settings-tabs-track"
            style={{
              width: `calc((100% - 11px) / ${settingsSections.length})`,
              transform: `translateX(calc(${settingsSections.indexOf(activeSection)} * (100% + 3px)))`,
            }}
            aria-hidden="true"
          />
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
          {import.meta.env.DEV && <TabsTrigger value="dev">Dev</TabsTrigger>}
        </TabsList>
      </Tabs>
      <section className="settings-card">
        {activeSection === 'appearance' && (
          <>
            <div className="settings-section">
              <div>
                <h2>Theme</h2>
                <p>Choose how Taskboard looks on your device.</p>
              </div>
              <div className="theme-toggle" role="group" aria-label="Theme">
                <button
                  className={theme === 'light' ? 'active' : ''}
                  onClick={() => selectBuiltInTheme('light')}
                  aria-pressed={theme === 'light'}
                >
                  <Sun size={16} /> Light
                </button>
                <button
                  className={theme === 'dark' ? 'active' : ''}
                  onClick={() => selectBuiltInTheme('dark')}
                  aria-pressed={theme === 'dark'}
                >
                  <Moon size={16} /> Dark
                </button>
                <button
                  className={theme === 'system' ? 'active' : ''}
                  onClick={() => selectBuiltInTheme('system')}
                  aria-pressed={theme === 'system'}
                >
                  <Monitor size={16} /> Device
                </button>
              </div>
            </div>
            <div className="settings-section custom-theme-settings">
              <div>
                <h2>Custom theme</h2>
                <p>
                  {customTheme
                    ? `${customTheme.name}${customTheme.author ? ` by ${customTheme.author}` : ''}`
                    : 'Import a theme JSON file.'}
                </p>
                {themeImportError && <small className="settings-error">{themeImportError}</small>}
              </div>
              <div className="custom-theme-controls">
                <div className="theme-toggle">
                  <button
                    type="button"
                    className="button button-quiet"
                    onClick={() => {
                      setThemeImportError('');
                      setThemePasteOpen(true);
                    }}
                  >
                    Paste theme
                  </button>
                  <label className="button button-quiet">
                    <Upload size={16} /> Import file
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={handleThemeImport}
                      hidden
                    />
                  </label>
                  {customTheme && (
                    <button
                      type="button"
                      className="button button-quiet"
                      onClick={() => {
                        clearCustomTheme();
                        setCustomTheme(null);
                      }}
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div className="settings-section font-size-settings">
              <div>
                <h2>Font size</h2>
                <p>Adjust the text size across Taskboard.</p>
              </div>
              <div className="theme-toggle" role="group" aria-label="Font size">
                {fontSizes.map((option) => (
                  <button
                    key={option.value}
                    className={fontSize === option.value ? 'active' : ''}
                    onClick={() => {
                      setFontSize(option.value);
                      void settingsStore.update({ fontSize: option.value });
                    }}
                    aria-pressed={fontSize === option.value}
                  >
                    {option.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="settings-section accent-settings">
              <div>
                <h2>Accent color</h2>
                <p>Choose the color used for your Taskboard accents.</p>
              </div>
              <ColorPicker
                value={accentColor}
                onChange={(nextColor) => {
                  setAccentColor(nextColor);
                  void settingsStore.update({ accentColor: nextColor });
                }}
                ariaLabel="Accent color"
                customAriaLabel="Custom accent color"
                customInputAriaLabel="Choose a custom accent color"
              />
            </div>
          </>
        )}
        {activeSection === 'account' && (
          <div className="settings-section account-settings">
            <div className="account-header">
              <div>
                <h2>Account</h2>
                <p>{pb.authStore.record?.email}</p>
              </div>
              <button className="button button-quiet" onClick={() => pb.authStore.clear()}>
                Log out
              </button>
            </div>
            <div className="account-actions">
              <button
                className="account-action"
                type="button"
                onClick={() => setAccountModal('email')}
              >
                <span>
                  <strong>Change email</strong>
                  <small>We will send a confirmation link to your new address.</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
              <button
                className="account-action"
                type="button"
                onClick={() => setAccountModal('password')}
              >
                <span>
                  <strong>Change password</strong>
                  <small>Use a password you do not use anywhere else.</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
              <button className="account-action" type="button" onClick={() => void exportAccount()}>
                <span>
                  <strong>Export account data</strong>
                  <small>Download your tasks, events, contacts, and account data as JSON.</small>
                </span>
                <Download size={18} aria-hidden="true" />
              </button>
              <button
                className="account-action account-action-danger"
                type="button"
                onClick={() => {
                  setDeleteError('');
                  setDeleteConfirmation('');
                  setAccountModal('delete');
                }}
              >
                <span>
                  <strong>Delete account</strong>
                  <small>Permanently remove your account and its data.</small>
                </span>
                <Trash2 size={18} aria-hidden="true" />
              </button>
              {deleteError && accountModal !== 'delete' && (
                <p className="form-error" role="alert">
                  {deleteError}
                </p>
              )}
            </div>
            <section className="authorized-mcp-clients" aria-label="Authorized MCP clients">
              <div>
                <h2>Authorized MCP clients</h2>
                <p>Apps connected to Taskboard through MCP OAuth.</p>
              </div>
              {mcpClientError && <p className="form-error" role="alert">{mcpClientError}</p>}
              {mcpClients.length === 0 ? <p>No active MCP clients.</p> : mcpClients.map((client) => (
                <div className="app-password-row" key={client.id}>
                  <span><code>{client.id}</code> · {client.sessions} active session{client.sessions === 1 ? '' : 's'}</span>
                  <button type="button" aria-label={`Revoke MCP client ${client.id}`} disabled={mcpClientBusy === client.id} onClick={() => void revokeMCPClient(client.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </section>
            {ssoProviders.length > 0 && (
              <div className="account-sso">
                <div>
                  <h2>Single sign-on</h2>
                  <p>Link a work or personal SSO account for faster sign-in.</p>
                </div>
                <div className="sso-account-list">
                  {ssoProviders.some((provider) => !linkedSsoAccounts.some((account) => account.provider === provider.name)) && (
                    <input type="password" autoComplete="current-password" aria-label="Current password to link SSO" placeholder="Current password required to link SSO" value={ssoLinkPassword} onChange={(event) => setSsoLinkPassword(event.target.value)} />
                  )}
                  <button className="button button-quiet" type="button" onClick={() => void sendSsoPasswordRecovery()}>Set or reset password by email</button>
                  {ssoProviders.map((provider) => {
                    const linked = linkedSsoAccounts.some(
                      (account) => account.provider === provider.name,
                    );
                    return (
                      <div className="sso-account-row" key={provider.name}>
                        <span>
                          <strong>{provider.displayName}</strong>
                          <small>{linked ? 'Linked' : 'Not linked'}</small>
                        </span>
                        <button
                          className="button button-quiet"
                          type="button"
                          disabled={ssoBusy !== null || (linked && linkedSsoAccounts.length <= 1)}
                          onClick={() => void (linked ? unlinkSso(provider) : linkSso(provider))}
                        >
                          {ssoBusy === provider.name
                            ? linked
                              ? 'Unlinking…'
                              : 'Opening SSO…'
                            : linked
                              ? 'Unlink'
                              : `Link ${provider.displayName}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
                {ssoError && <p className="error-text">{ssoError}</p>}
                {ssoRecoveryMessage && <p className="form-message" role="status">{ssoRecoveryMessage}</p>}
              </div>
            )}
          </div>
        )}
        {activeSection === 'calendar' && (
          <>
            <div className="settings-section week-start-settings">
              <div>
                <h2>Week starts on</h2>
                <p>Choose the first day shown in calendar weeks.</p>
              </div>
              <div className="theme-toggle" role="group" aria-label="Week starts on">
                <button
                  className={weekStart === 'sunday' ? 'active' : ''}
                  onClick={() => {
                    localStorage.setItem(weekStartStorageKey, 'sunday');
                    setWeekStart('sunday');
                    void settingsStore.update({ weekStart: 'sunday' });
                    onChanged?.();
                  }}
                  aria-pressed={weekStart === 'sunday'}
                >
                  Sunday
                </button>
                <button
                  className={weekStart === 'monday' ? 'active' : ''}
                  onClick={() => {
                    localStorage.setItem(weekStartStorageKey, 'monday');
                    setWeekStart('monday');
                    void settingsStore.update({ weekStart: 'monday' });
                    onChanged?.();
                  }}
                  aria-pressed={weekStart === 'monday'}
                >
                  Monday
                </button>
              </div>
            </div>
            <div className="settings-section">
              <div>
                <h2>Default list</h2>
                <p>Choose the fallback list for inline task adding in All lists.</p>
              </div>
              <select
                className="settings-select"
                aria-label="Default list"
                value={
                  getActiveContainers(lists).some(
                    (container) => container.kind === 'list' && container.id === defaultListId,
                  )
                    ? defaultListId
                    : ''
                }
                onChange={(event) => {
                  setDefaultListId(userId, event.target.value);
                  setDefaultList(event.target.value);
                  onChanged?.();
                }}
              >
                <option value="">None</option>
                {getActiveContainers(lists)
                  .filter((container) => container.kind === 'list')
                  .map((container) => (
                    <option key={container.id} value={container.id}>
                      {container.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="settings-section calendar-settings">
              <ContainerManager
                containers={managedContainers}
                onUpdate={updateContainer}
                onVisibilityChange={setContainerVisible}
                onArchiveChange={setContainerArchived}
                onRemove={removeContainer}
              />
            </div>
            <div className="settings-section calendar-settings">
              <div>
                <h2>Calendars</h2>
                <p>Import an iCalendar file or connect a calendar through CalDAV.</p>
                {calendarIOError && <p className="error-text">{calendarIOError}</p>}
                {importedCalendars.length > 0 && (
                  <div className="imported-calendars">
                    {importedCalendars.map((calendar) => (
                      <span key={calendar}>
                        <CalendarDays size={13} />
                        {calendar}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="button button-quiet import-button">
                  <Upload size={16} /> {calendarIOBusy ? 'Working…' : 'Import calendar'}
                  <input
                    type="file"
                    accept=".ics,.ical,text/calendar"
                    multiple
                    onChange={(event) => void handleImport(event)}
                    disabled={calendarIOBusy}
                  />
                </label>
                {getActiveContainers(lists)
                  .filter((container) => container.kind === 'calendar')
                  .map((calendar) => (
                    <button
                      key={calendar.id}
                      className="button button-quiet"
                      disabled={calendarIOBusy}
                      onClick={() => void exportCalendar(calendar.id, calendar.name)}
                    >
                      Export {calendar.name}
                    </button>
                  ))}
              </div>
            </div>
            <div className="settings-section calendar-settings">
              <div>
                <h2>Import from CalDAV</h2>
                <p>
                  Manually import events and tasks from an existing CalDAV server. You can save
                  accounts (passwords encrypted at rest) for repeat manual imports without
                  automatic sync.
                </p>
              </div>
              <div className="settings-actions">
                <button
                  type="button"
                  className="button button-quiet"
                  disabled={calendarIOBusy}
                  onClick={() => void openCalDavModal()}
                >
                  Import from CalDAV
                </button>
              </div>
              {calDavModalOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Import from CalDAV"
                  style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 60,
                    background: 'rgba(0, 0, 0, 0.5)',
                    display: 'grid',
                    placeItems: 'center',
                    padding: '1rem',
                  }}
                >
                  <div
                    style={{
                      background: 'var(--card, var(--background))',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius, 12px)',
                      width: 'min(540px, 100%)',
                      maxHeight: '85vh',
                      overflowY: 'auto',
                      padding: '1.25rem',
                      display: 'grid',
                      gap: '1rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h3 style={{ margin: 0 }}>Import from CalDAV</h3>
                      <button
                        type="button"
                        className="button button-quiet"
                        onClick={() => setCalDavModalOpen(false)}
                      >
                        Close
                      </button>
                    </div>
                    {calendarIOError && <p className="field-error" style={{ margin: 0 }}>{calendarIOError}</p>}

                    {calDavModalStep === 'select' && (
                      <div style={{ display: 'grid', gap: '0.75rem' }}>
                        <p style={{ margin: 0, fontSize: '0.875rem', opacity: 0.8 }}>
                          Select a saved CalDAV account to discover calendars, or add a new account.
                        </p>
                        {calDavAccounts.map((acc) => (
                          <div
                            key={acc.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '0.75rem',
                              padding: '0.75rem',
                              border: '1px solid var(--border)',
                              borderRadius: 'var(--radius, 8px)',
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 600 }}>{acc.name}</div>
                              <div style={{ fontSize: '0.8rem', opacity: 0.75, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {acc.url} {acc.username ? `(${acc.username})` : ''}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
                              <button
                                type="button"
                                className="button"
                                disabled={calendarIOBusy}
                                onClick={() => {
                                  setCalDavActiveAccountId(acc.id);
                                  void discoverWithPayload({ accountId: acc.id });
                                }}
                              >
                                {calendarIOBusy ? 'Working…' : 'Select'}
                              </button>
                              <button
                                type="button"
                                className="button button-quiet"
                                disabled={calendarIOBusy}
                                onClick={() => void deleteSavedCalDavAccount(acc.id)}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))}
                        <div>
                          <button
                            type="button"
                            className="button button-quiet"
                            disabled={calendarIOBusy}
                            onClick={() => {
                              setCalendarIOError('');
                              setCalDavModalStep('add');
                            }}
                          >
                            + Add new account
                          </button>
                        </div>
                      </div>
                    )}

                    {calDavModalStep === 'add' && (
                      <form onSubmit={(event) => void handleCalDavDiscover(event)} className="calendar-import-form">
                        <label>
                          CalDAV server or calendar URL
                          <input
                            type="url"
                            required
                            value={calDavSource}
                            onChange={(event) => setCalDavSource(event.target.value)}
                            placeholder="https://calendar.example/dav/"
                          />
                        </label>
                        <label>
                          Username
                          <input
                            autoComplete="username"
                            value={calDavUsername}
                            onChange={(event) => setCalDavUsername(event.target.value)}
                          />
                        </label>
                        <label>
                          Password
                          <input
                            type="password"
                            autoComplete="current-password"
                            value={calDavPassword}
                            onChange={(event) => setCalDavPassword(event.target.value)}
                          />
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <input
                            type="checkbox"
                            checked={calDavSaveAccount}
                            onChange={(event) => setCalDavSaveAccount(event.target.checked)}
                          />
                          <span>Save account for future manual imports (password encrypted)</span>
                        </label>
                        {calDavSaveAccount && (
                          <label>
                            Account label (optional)
                            <input
                              value={calDavAccountName}
                              onChange={(event) => setCalDavAccountName(event.target.value)}
                              placeholder="e.g. Homelab Nextcloud"
                            />
                          </label>
                        )}
                        {calDavSaveAccount && !calDavEncryptionConfigured && (
                          <p style={{ margin: 0, fontSize: '0.8rem', opacity: 0.75 }}>
                            Note: Set <code>TASKBOARD_CALDAV_ENCRYPTION_KEY</code> on the server to save passwords.
                          </p>
                        )}
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button className="button" type="submit" disabled={calendarIOBusy}>
                            {calendarIOBusy ? 'Discovering…' : 'Discover calendars'}
                          </button>
                          {calDavAccounts.length > 0 && (
                            <button
                              type="button"
                              className="button button-quiet"
                              disabled={calendarIOBusy}
                              onClick={() => setCalDavModalStep('select')}
                            >
                              Back
                            </button>
                          )}
                        </div>
                      </form>
                    )}

                    {calDavModalStep === 'map' && (
                      <div style={{ display: 'grid', gap: '0.75rem' }}>
                        <p style={{ margin: 0, fontSize: '0.875rem', opacity: 0.8 }}>
                          Choose which calendars to import and where events or tasks should go.
                        </p>
                        {calDavDiscovered.map((item, idx) => {
                          const activeCalendars = getActiveContainers(lists).filter((c) => c.kind === 'calendar');
                          const activeLists = getActiveContainers(lists).filter((c) => c.kind === 'list');
                          return (
                            <div
                              key={item.url}
                              style={{
                                display: 'grid',
                                gap: '0.5rem',
                                padding: '0.75rem',
                                border: '1px solid var(--border)',
                                borderRadius: 'var(--radius, 8px)',
                              }}
                            >
                              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 500 }}>
                                <input
                                  type="checkbox"
                                  checked={item.selected}
                                  onChange={(e) =>
                                    setCalDavDiscovered((prev) =>
                                      prev.map((entry, i) => (i === idx ? { ...entry, selected: e.target.checked } : entry)),
                                    )
                                  }
                                />
                                <span>{item.name}</span>
                              </label>
                              {item.selected && item.supportsEvents && (
                                <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.875rem' }}>
                                  Events target
                                  <select
                                    value={item.eventTarget}
                                    onChange={(e) =>
                                      setCalDavDiscovered((prev) =>
                                        prev.map((entry, i) => (i === idx ? { ...entry, eventTarget: e.target.value } : entry)),
                                      )
                                    }
                                  >
                                    <option value="__new__">Create new calendar “{item.name}”</option>
                                    {activeCalendars.map((cal) => (
                                      <option key={cal.id} value={cal.id}>
                                        {cal.name}
                                      </option>
                                    ))}
                                    <option value="__skip__">Skip events</option>
                                  </select>
                                </label>
                              )}
                              {item.selected && item.supportsTodos && (
                                <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.875rem' }}>
                                  Tasks target
                                  <select
                                    value={item.todoTarget}
                                    onChange={(e) =>
                                      setCalDavDiscovered((prev) =>
                                        prev.map((entry, i) => (i === idx ? { ...entry, todoTarget: e.target.value } : entry)),
                                      )
                                    }
                                  >
                                    <option value="__new__">Create new list “{item.name}”</option>
                                    {activeLists.map((list) => (
                                      <option key={list.id} value={list.id}>
                                        {list.name}
                                      </option>
                                    ))}
                                    <option value="__skip__">Skip tasks</option>
                                  </select>
                                </label>
                              )}
                            </div>
                          );
                        })}
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            type="button"
                            className="button"
                            disabled={calendarIOBusy}
                            onClick={() => void handleCalDavImport()}
                          >
                            {calendarIOBusy ? 'Importing…' : 'Import selected'}
                          </button>
                          <button
                            type="button"
                            className="button button-quiet"
                            disabled={calendarIOBusy}
                            onClick={() => setCalDavModalStep(calDavAccounts.length > 0 ? 'select' : 'add')}
                          >
                            Back
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="settings-section calendar-sync-settings">
              <div>
                <h2>Calendar and contact sync</h2>
                <p>
                  CalDAV calendar sync is in beta. Add the server URL to a CalDAV client and sign in
                  with your account email and a DAV app password. The server advertises your
                  calendars after sign-in.
                </p>
                <div className="sync-urls">
                  <label>
                    CalDAV server URL<code>{caldavBaseUrl}</code>
                  </label>
                  <label>
                    CardDAV server URL<code>{carddavBaseUrl}</code>
                  </label>
                </div>
                <div className="app-passwords">
                  <strong>Setup</strong>
                  <ol>
                    <li>Generate an app password below and copy it; it is shown once.</li>
                    <li>In your calendar client, add an account using the CalDAV server URL.</li>
                    <li>Use your Taskboard account email as the user name and the app password.</li>
                  </ol>
                  <strong>DAV app passwords</strong>
                  <p>
                    App passwords can be used instead of your real password. You will only see the
                    secret once.
                  </p>
                  <div className="app-password-create">
                    <input
                      aria-label="App password name"
                      value={newPasswordName}
                      onChange={(event) => setNewPasswordName(event.target.value)}
                      placeholder="Name, for example iPhone"
                    />
                    <button
                      className="button button-quiet"
                      onClick={() => void createAppPassword()}
                      disabled={appPasswordBusy}
                    >
                      {appPasswordBusy ? 'Generating…' : 'Generate password'}
                    </button>
                  </div>
                  {newPassword && (
                    <p className="new-app-password">
                      Copy this now: <code>{newPassword}</code>
                    </p>
                  )}
                  {appPasswordError && <p className="error-text">{appPasswordError}</p>}
                  {appPasswords.map((password) => (
                    <div className="app-password-row" key={password.id}>
                      <span>{password.name || 'Unnamed app password'}</span>
                      <button
                        aria-label={`Revoke ${password.name || 'app password'}`}
                        onClick={() => void revokeAppPassword(password.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <span className="status-pill">
                <span /> CalDAV beta · CardDAV available
              </span>
            </div>
          </>
        )}
        {activeSection === 'integrations' && (
          <div className="settings-section integrations-settings">
            <div><h2>API tokens</h2><p>Create named bearer tokens for API tools. Secrets are shown once and can be revoked here.</p></div>
            <div className="app-password-create"><input aria-label="API token name" value={apiTokenName} onChange={(event) => setApiTokenName(event.target.value)} placeholder="Name, for example automation" /><button className="button button-quiet" type="button" onClick={() => void createApiToken()} disabled={apiTokenBusy || !apiTokenName.trim()}>{apiTokenBusy ? 'Creating…' : 'Create API token'}</button></div>
            {apiTokenError && <p className="form-error" role="alert">{apiTokenError}</p>}
            {apiToken && <div className="new-app-password"><code>{apiToken}</code><button type="button" aria-label="Copy API token" onClick={() => void navigator.clipboard.writeText(apiToken)}><Copy size={15} /></button><p>Copy now. Revoke it below when it is no longer needed.</p></div>}
            {apiTokens.map((token) => <div className="app-password-row" key={token.id}><span>{token.name} · {new Date(token.created).toLocaleDateString()}</span><button type="button" aria-label={`Revoke API token ${token.name}`} onClick={() => void revokeApiToken(token.id)}><Trash2 size={14} /></button></div>)}
            <div><h2>MCP credentials</h2><p>Connected MCP apps use OAuth credentials and can be revoked here.</p></div>
            <div className="app-password-create"><input aria-label="MCP OAuth redirect URL" type="url" value={mcpRedirectUri} onChange={(event) => setMcpRedirectUri(event.target.value)} placeholder="https://app.example/oauth/callback" /><button className="button button-quiet" type="button" onClick={() => void createMcpClient()} disabled={!mcpRedirectUri.trim()}>Create MCP client</button></div>
            {newMcpClientId && <p className="new-app-password">MCP client ID: <code>{newMcpClientId}</code></p>}
            {mcpClientError && <p className="form-error" role="alert">{mcpClientError}</p>}
            {mcpClients.length === 0 ? <p>No active MCP clients.</p> : mcpClients.map((client) => <div className="app-password-row" key={client.id}><span><code>{client.id}</code> · {client.sessions} active sessions</span><button type="button" aria-label={`Revoke MCP client ${client.id}`} disabled={mcpClientBusy === client.id} onClick={() => void revokeMCPClient(client.id)}><Trash2 size={14} /></button></div>)}
            <div><h2>CalDAV credentials</h2><p>Generate an app password for CalDAV and CardDAV clients. It is shown only once.</p></div>
            <div className="app-password-create"><input aria-label="CalDAV credential name" value={newPasswordName} onChange={(event) => setNewPasswordName(event.target.value)} placeholder="Name, for example phone" /><button className="button button-quiet" type="button" onClick={() => void createAppPassword()} disabled={appPasswordBusy}>{appPasswordBusy ? 'Creating…' : 'Create CalDAV credential'}</button></div>
            {newPassword && <p className="new-app-password"><code>{newPassword}</code></p>}
            {appPasswordError && <p className="form-error" role="alert">{appPasswordError}</p>}
            {appPasswords.map((password) => <div className="app-password-row" key={password.id}><span>{password.name}</span><button type="button" aria-label={`Revoke CalDAV credential ${password.name}`} onClick={() => void revokeAppPassword(password.id)}><Trash2 size={14} /></button></div>)}
            <div className="sync-urls"><label>CalDAV server URL<code>{caldavBaseUrl}</code></label><label>CardDAV server URL<code>{carddavBaseUrl}</code></label></div>
          </div>
        )}
        {import.meta.env.DEV && activeSection === 'dev' && (
          <div className="settings-section">
            <div>
              <h2>Development data</h2>
              <p>
                Create sample contacts, calendars, lists, events, and todos dated over the next
                three weeks.
              </p>
            </div>
            <div>
              <button
                className="button button-primary"
                onClick={() => void loadDevDefaults()}
                disabled={devSeedBusy}
              >
                <Database size={16} /> {devSeedBusy ? 'Loading…' : 'Load defaults'}
              </button>
              {devSeedMessage && (
                <p className="form-message" role="status">
                  {devSeedMessage}
                </p>
              )}
              {devSeedError && (
                <p className="form-error" role="alert">
                  {devSeedError}
                </p>
              )}
            </div>
          </div>
        )}
      </section>
      {themePasteOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setThemePasteOpen(false)}
        >
          <div
            className="composer custom-theme-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="custom-theme-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="composer-header">
              <div>
                <h2 id="custom-theme-modal-title">Paste custom theme</h2>
                <p className="modal-subtitle">Paste the complete theme JSON, then apply it.</p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setThemePasteOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <textarea
              className="custom-theme-input"
              value={themeText}
              onChange={(event) => setThemeText(event.target.value)}
              placeholder="Paste theme JSON here"
              aria-label="Paste custom theme JSON"
              rows={12}
              autoFocus
            />
            {themeImportError && <small className="settings-error">{themeImportError}</small>}
            <div className="modal-actions">
              <button
                type="button"
                className="button button-quiet"
                onClick={() => setThemePasteOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={() => applyThemeText(themeText)}
                disabled={!themeText.trim()}
              >
                Apply theme
              </button>
            </div>
          </div>
        </div>
      )}
      {accountModal && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setAccountModal(null)}
        >
          <div
            className="composer account-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="composer-header">
              <div>
                <h2 id="account-modal-title">
                  {accountModal === 'email'
                    ? 'Change email'
                    : accountModal === 'password'
                      ? 'Change password'
                      : 'Delete account'}
                </h2>
                <p className="modal-subtitle">
                  {accountModal === 'email'
                    ? 'We will send a confirmation link to your new address.'
                    : accountModal === 'password'
                      ? 'Use a password you do not use anywhere else.'
                      : 'This permanently deletes your account and all app data. This cannot be undone.'}
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setAccountModal(null)}
                aria-label="Close"
              >
                <X size={19} />
              </button>
            </div>
            {accountModal === 'email' ? (
              <form className="account-form" onSubmit={(event) => void requestEmailChange(event)}>
                <label>
                  New email
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={newEmail}
                    onChange={(event) => setNewEmail(event.target.value)}
                  />
                </label>
                {emailError && (
                  <p className="form-error" role="alert">
                    {emailError}
                  </p>
                )}
                {emailMessage && (
                  <p className="form-message" role="status">
                    {emailMessage}
                  </p>
                )}
                <button className="button button-primary" disabled={emailBusy}>
                  {emailBusy ? 'Sending…' : 'Change email'}
                </button>
              </form>
            ) : accountModal === 'password' ? (
              <form className="account-form" onSubmit={(event) => void changePassword(event)}>
                <label>
                  Current password
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                  />
                </label>
                <label>
                  New password
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={passwordConfirmation}
                    onChange={(event) => setPasswordConfirmation(event.target.value)}
                  />
                </label>
                {passwordError && (
                  <p className="form-error" role="alert">
                    {passwordError}
                  </p>
                )}
                {passwordMessage && (
                  <p className="form-message" role="status">
                    {passwordMessage}
                  </p>
                )}
                <button className="button button-primary" disabled={passwordBusy}>
                  {passwordBusy ? 'Changing…' : 'Change password'}
                </button>
              </form>
            ) : (
              <form className="account-form" onSubmit={(event) => void deleteAccount(event)}>
                <label>
                  Type your account email to confirm
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={deleteConfirmation}
                    onChange={(event) => setDeleteConfirmation(event.target.value)}
                  />
                </label>
                {deleteError && (
                  <p className="form-error" role="alert">
                    {deleteError}
                  </p>
                )}
                <button className="button button-destructive" disabled={deleteBusy}>
                  {deleteBusy ? 'Deleting…' : 'Delete account and data'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
