/*
 * The theme (magid-ui-kit.md §3): a stored preference "system" | "light" | "dark" (localStorage `magid-theme`,
 * default "system"), the effective theme on <html data-theme="dark|light">, and "system" following the OS live.
 * index.html sets the same attributes before the first paint; this module keeps them in step afterwards.
 *
 * @author Mark-Marion Gondelman (Orchestration)
 * @author Code: Claude Code (agentic implementation)
 */

export type ThemePref = 'system' | 'light' | 'dark';

export const THEME_KEY = 'magid-theme';
const PREFS: readonly ThemePref[] = ['system', 'light', 'dark'];

function darkQuery(): MediaQueryList | null {
  return typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
}

// The theme the page's link asks for (?theme=…): it holds for this visit and is not stored; a choice in the Options
// ends it.
let visitPref: ThemePref | null = null;

/** Sets (or with null drops) this visit's theme and applies it; the stored preference stays. */
export function setVisitTheme(pref: ThemePref | null): void {
  visitPref = pref;
  applyTheme();
}

/** This visit's theme, else the stored preference; "system" when none is stored, storage is blocked, or the value is unknown. */
export function getThemePref(): ThemePref {
  if (visitPref) return visitPref;
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return PREFS.includes(stored as ThemePref) ? (stored as ThemePref) : 'system';
  } catch {
    return 'system';
  }
}

/** Writes the effective theme and the preference to <html>. */
export function applyTheme(pref: ThemePref = getThemePref()): void {
  const dark = pref === 'dark' || (pref === 'system' && !!darkQuery()?.matches);
  const root = document.documentElement;
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  root.setAttribute('data-theme-pref', pref);
}

/** Stores the preference and applies it at once. */
export function setThemePref(pref: ThemePref): void {
  visitPref = null;
  try { localStorage.setItem(THEME_KEY, pref); } catch { /* storage blocked: applies for this page only */ }
  applyTheme(pref);
}

/**
 * Follows the OS while the preference is "system". Returns the function that stops following.
 */
export function followSystemTheme(): () => void {
  const mq = darkQuery();
  if (!mq) return () => {};
  const onChange = () => { if (getThemePref() === 'system') applyTheme('system'); };
  if (mq.addEventListener) {
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }
  mq.addListener(onChange);
  return () => mq.removeListener(onChange);
}
