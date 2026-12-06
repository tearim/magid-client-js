import { describe, it, expect, beforeEach } from 'vitest';
import { applyTheme, getThemePref, setThemePref, THEME_KEY } from './theme';

function osPrefersDark(dark: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: dark && query === '(prefers-color-scheme: dark)', media: query,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    onchange: null, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

describe('theme', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-pref');
  });

  it('the preference is "system" when none is stored', () => {
    expect(getThemePref()).toBe('system');
  });

  it('an unknown stored value counts as "system"', () => {
    localStorage.setItem(THEME_KEY, 'sepia');

    expect(getThemePref()).toBe('system');
  });

  it('"system" follows a dark OS', () => {
    osPrefersDark(true);

    applyTheme('system');

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('"system" follows a light OS', () => {
    osPrefersDark(false);

    applyTheme('system');

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('a chosen theme beats the OS', () => {
    osPrefersDark(true);

    setThemePref('light');

    expect([document.documentElement.getAttribute('data-theme'), localStorage.getItem(THEME_KEY),
      document.documentElement.getAttribute('data-theme-pref')]).toEqual(['light', 'light', 'light']);
  });
});
