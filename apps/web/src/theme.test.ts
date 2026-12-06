import { describe, expect, it } from 'vitest';
import { customThemeColorKeys, parseCustomTheme } from './theme';

const validTheme = {
  version: 1,
  id: 'dracula',
  name: 'Dracula',
  appearance: 'dark',
  colors: Object.fromEntries(customThemeColorKeys.map((key) => [key, '#282a36'])),
};

describe('custom themes', () => {
  it('accepts the custom theme format', () => {
    expect(parseCustomTheme(validTheme)).toMatchObject({
      id: 'dracula',
      name: 'Dracula',
      appearance: 'dark',
    });
  });

  it('rejects themes with missing or unsafe colors', () => {
    expect(parseCustomTheme({ ...validTheme, colors: { ...validTheme.colors, canvas: 'red' } })).toBeNull();
    expect(parseCustomTheme({ ...validTheme, version: 2 })).toBeNull();
  });
});

import { applyCustomTheme } from './theme';

describe('applyCustomTheme', () => {
  it('sets kebab-case CSS variables and removes --shadow on clear', () => {
    const props = new Map<string, string>();
    const attrs = new Map<string, string>();
    const prevDocument = globalThis.document;
    globalThis.document = {
      documentElement: {
        style: {
          setProperty: (k: string, v: string) => props.set(k, v),
          removeProperty: (k: string) => props.delete(k),
        },
        setAttribute: (k: string, v: string) => attrs.set(k, v),
        removeAttribute: (k: string) => attrs.delete(k),
      },
    } as unknown as Document;

    try {
      const theme = parseCustomTheme(validTheme);
      applyCustomTheme(theme);
      expect(props.get('--secondary-foreground')).toBe('#282a36');
      expect(props.get('--muted-foreground')).toBe('#282a36');
      expect(props.get('--sidebar-border')).toBe('#282a36');
      expect(props.has('--shadow')).toBe(true);

      applyCustomTheme(null);
      expect(props.has('--secondary-foreground')).toBe(false);
      expect(props.has('--shadow')).toBe(false);
    } finally {
      globalThis.document = prevDocument;
    }
  });
});
