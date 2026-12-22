// localStorage-backed preferences of one Magid instance. Embedded instances prefix their keys (MagidMountOptions
// storagePrefix), so they can't collide with the host page's own keys; the full app uses no prefix.
export function createPrefs(prefix = '') {
  const key = (k: string) => prefix + k;
  return {
    get:        (k: string, fallback = '') => localStorage.getItem(key(k)) ?? fallback,
    getBoolean: (k: string) => localStorage.getItem(key(k)) === 'true',
    getDouble:  (k: string) => parseFloat(localStorage.getItem(key(k)) ?? '0') || 0,
    set:        (k: string, v: string)  => localStorage.setItem(key(k), v),
    setBoolean: (k: string, v: boolean) => localStorage.setItem(key(k), String(v)),
    setDouble:  (k: string, v: number)  => localStorage.setItem(key(k), String(v)),
  };
}

export type Prefs = ReturnType<typeof createPrefs>;

export const PREF_KEYS = {
  SERVER_ADDRESS:             'server.address',
  STORY_XML:                  'story.xml',
  STARTUP_ARM_XML:            'startup.arm.xml',
  NARRATION_IGNORE_TIMELINES: 'narration.ignoretimelines',
  NARRATION_IGNORE_TEXT_TL:   'narration.ignoretexttimelines',
  VIEWPORT_IGNORE_MAXIMIZE:   'viewport.ignoremaximization',
  DEBUG_ALWAYS_ALLOW_CONNECTIVITY: 'debug.alwaysallowconnectivity',
  MUSIC_VOLUME:               'music.volume',
  // The player pressed End session: no connect at startup until they connect again.
  SESSION_ENDED:              'session.ended',
  // The header: 'expanded' or 'reading' (magid-ui-kit.md §13.5); the hint at its toggle was shown.
  MENU:                       'magid-menu',
  MENU_HINT_SHOWN:            'magid-menu-hint',
  // 'false': the letter shortcuts are switched off (§14). On by default: read it with shortcutsEnabled.
  SHORTCUTS:                  'magid-shortcuts',
  // 'false': the hotkeys a story gives its choices are switched off. On by default: read it with storyHotkeysEnabled.
  STORY_HOTKEYS:              'magid-story-hotkeys',
  // Session id / file request token are persisted by @magiden/client-core (STORAGE_KEYS) through these prefs.
} as const;

/** Whether the player has the keyboard shortcuts on (the default). */
export function shortcutsEnabled(prefs: Prefs): boolean {
  return prefs.get(PREF_KEYS.SHORTCUTS, 'true') !== 'false';
}

/** Whether a story's hotkeys work: the player has them on (the default) and the keyboard shortcuts as well. */
export function storyHotkeysEnabled(prefs: Prefs): boolean {
  return shortcutsEnabled(prefs) && prefs.get(PREF_KEYS.STORY_HOTKEYS, 'true') !== 'false';
}

const URL_HISTORY_KEY = 'server.address.history';
const URL_HISTORY_MAX = 10;
// per server of the history: its name (from the session) and the stories last armed there; welcome page cards
const SERVER_DETAILS_KEY = 'server.address.details';
const SERVER_STORIES_MAX = 5;

/** A story armed on a server. */
export interface StoryEntry {
  /** The story file (the path set-xml takes). */
  path: string;
  /** Its name in the server's story list, when it had one. */
  name?: string;
}

/** What the client remembers about a server it was connected to. */
export interface ServerEntry {
  url: string;
  /** The server's name, as its session announced it. */
  name?: string;
  /** The stories last armed on it, newest first, at most five. */
  stories: StoryEntry[];
}

// stored per url; `story` is the single last story an earlier version kept
interface StoredDetails { name?: string; stories?: StoryEntry[]; story?: string }
type ServerDetails = Record<string, StoredDetails>;

function storiesOf(d: StoredDetails | undefined): StoryEntry[] {
  if (!d) return [];
  if (Array.isArray(d.stories)) return d.stories.filter((e) => e && typeof e.path === 'string');
  return typeof d.story === 'string' ? [{ path: d.story }] : [];
}

export function createUrlHistory(prefs: Prefs) {
  const readJson = <T,>(key: string, fallback: T): T => {
    try {
      return JSON.parse(prefs.get(key, '')) as T ?? fallback;
    } catch {
      return fallback;
    }
  };
  const details = (): ServerDetails => {
    const d = readJson<ServerDetails>(SERVER_DETAILS_KEY, {});
    return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  };
  const update = (url: string, change: (current: StoredDetails) => StoredDetails) => {
    const d = details();
    d[url] = change(d[url] ?? {});
    prefs.set(SERVER_DETAILS_KEY, JSON.stringify(d));
  };

  return {
    get(): string[] {
      const list = readJson<unknown>(URL_HISTORY_KEY, []);
      return Array.isArray(list) ? list.filter((u): u is string => typeof u === 'string') : [];
    },
    /** Puts `url` first; servers that fall off the end are forgotten, their details too. */
    add(url: string): void {
      const list = [url, ...this.get().filter((u) => u !== url)].slice(0, URL_HISTORY_MAX);
      prefs.set(URL_HISTORY_KEY, JSON.stringify(list));
      const d = details();
      const kept = Object.fromEntries(Object.entries(d).filter(([u]) => list.includes(u)));
      if (Object.keys(kept).length !== Object.keys(d).length) prefs.set(SERVER_DETAILS_KEY, JSON.stringify(kept));
    },
    /** Remembers the server's name. */
    setName(url: string, name: string): void {
      update(url, (current) => ({ ...current, name }));
    },
    /** Remembers a story armed on the server: first in its list, which keeps the last five. */
    addStory(url: string, path: string, name?: string): void {
      update(url, (current) => {
        const stories = [{ path, ...(name ? { name } : {}) }, ...storiesOf(current).filter((e) => e.path !== path)];
        return { ...(current.name ? { name: current.name } : {}), stories: stories.slice(0, SERVER_STORIES_MAX) };
      });
    },
    /** The remembered servers, newest first, with what is known about each. */
    entries(): ServerEntry[] {
      const d = details();
      return this.get().map((url) => ({ url, ...(d[url]?.name ? { name: d[url].name } : {}), stories: storiesOf(d[url]) }));
    },
  };
}

export type UrlHistory = ReturnType<typeof createUrlHistory>;
