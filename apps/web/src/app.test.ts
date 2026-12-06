import { describe, expect, it, vi } from 'vitest';

vi.mock('./api/pocketbase', () => ({ pb: {} }));
vi.mock('./api/client', () => ({ apiBaseUrl: 'http://localhost' }));

import { compactLocalParts } from './app';

describe('compactLocalParts', () => {
  it('parses date-only compact strings', () => {
    expect(compactLocalParts('20260615')).toEqual({
      date: '2026-06-15',
      time: undefined,
    });
  });

  it('parses floating datetime compact strings', () => {
    expect(compactLocalParts('20260615T093000')).toEqual({
      date: '2026-06-15',
      time: '09:30',
    });
  });

  it('returns null for non-matching values', () => {
    expect(compactLocalParts('')).toBeNull();
    expect(compactLocalParts('2026-06-15')).toBeNull();
  });
});
