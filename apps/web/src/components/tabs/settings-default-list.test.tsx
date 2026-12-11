import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultListStorageKey, getActiveDefaultListId, getDefaultListId, setDefaultListId, type EntryContainer } from '../../data';

const list: EntryContainer = { id: 'one', name: 'One', color: '', count: 0, description: '', kind: 'list', archived: false };

afterEach(() => vi.unstubAllGlobals());

describe('default list storage', () => {
  it('handles missing and unavailable storage', () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    expect(defaultListStorageKey('user')).toBe('taskboard-default-list-user');
    expect(getDefaultListId('user')).toBe('');
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('unavailable'); } });
    expect(getDefaultListId('user')).toBe('');
  });

  it('only accepts active lists', () => {
    vi.stubGlobal('localStorage', { getItem: () => 'one' });
    expect(getActiveDefaultListId('user', [list])).toBe('one');
    expect(getActiveDefaultListId('user', [{ ...list, archived: true }])).toBe('');
    expect(getActiveDefaultListId('user', [])).toBe('');
    expect(getActiveDefaultListId('user', [{ ...list, kind: 'calendar' }])).toBe('');
  });

  it('writes and removes the selection and dispatches changes', () => {
    const storage = { setItem: vi.fn(), removeItem: vi.fn() };
    const dispatchEvent = vi.fn();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', { dispatchEvent });
    setDefaultListId('user', 'one');
    setDefaultListId('user', '');
    expect(storage.setItem).toHaveBeenCalledWith('taskboard-default-list-user', 'one');
    expect(storage.removeItem).toHaveBeenCalledWith('taskboard-default-list-user');
    expect(dispatchEvent).toHaveBeenCalledTimes(2);
    expect(dispatchEvent.mock.calls[0][0].type).toBe('taskboard-default-list-change');
  });
});
