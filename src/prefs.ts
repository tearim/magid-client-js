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
  // Session id / file request token are persisted by @magiden/client-core (STORAGE_KEYS) through these prefs.
} as const;

const URL_HISTORY_KEY = 'server.address.history';
const URL_HISTORY_MAX = 10;
// per server of the history: its name (from the session) and the last story armed there; welcome page cards
const SERVER_DETAILS_KEY = 'server.address.details';

/** What the client remembers about a server it was connected to. */
export interface ServerEntry {
  url: string;
  /** The server's name, as its session announced it. */
  name?: string;
  /** The story file last armed on it (the path set-xml takes). */
  story?: string;
}

type ServerDetails = Record<string, Omit<ServerEntry, 'url'>>;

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
  const update = (url: string, change: Omit<ServerEntry, 'url'>) => {
    const d = details();
    d[url] = { ...d[url], ...change };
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
      update(url, { name });
    },
    /** Remembers the story last armed on the server. */
    setStory(url: string, story: string): void {
      update(url, { story });
    },
    /** The remembered servers, newest first, with what is known about each. */
    entries(): ServerEntry[] {
      const d = details();
      return this.get().map((url) => ({ url, ...d[url] }));
    },
  };
}

export type UrlHistory = ReturnType<typeof createUrlHistory>;
