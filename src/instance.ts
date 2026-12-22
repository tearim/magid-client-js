import { MagidClient, STORAGE_KEYS, type MagidClientState } from '@magiden/client-core';
import { createStylesheetSync, type StylesheetTarget } from './dom/stylesheets';
import { createStore, type Store } from './store';
import { DEFAULT_SERVER, serverAllowed, storyAllowed, type ResolvedMountOptions } from './options';
import { createPrefs, createUrlHistory, PREF_KEYS, storyHotkeysEnabled, type Prefs, type UrlHistory } from './prefs';
import { HOTKEYS_NOTICE, sceneHasHotkeys } from './hotkeys';

// One Magid instance per mount (mount.ts): a @magiden/client-core MagidClient (it owns the protocol: session, recovery,
// config, detached elements, story loading), a store mirroring its state plus what is UI-only (toasts), the instance's
// prefs, and the MagidHost its page-level effects are aimed at. Same structure as magid-client-rct's store.

// Announced to the server as `client-type`: stories publish their web CSS for `browser,react`.
export const CLIENT_TYPE = 'browser';

export interface Toast {
  id: string;
  message: string;
  // Something went wrong (the session, the connection, the server). In reading mode it offers the menu.
  problem?: boolean;
}

export type MenuState = 'expanded' | 'reading';


export type MagidState = MagidClientState & {
  toasts: Toast[];
  // The server lobby is shown (a story is to be chosen); the session's scene, if any, waits behind it.
  lobby: boolean;
  // A session or a story is being opened: no screen is shown yet, so none flashes by on the way to it.
  opening: boolean;
  menu: MenuState;
};

// Where an instance's page-level effects go. The full app aims them at the page; an embedded instance at its element.
export interface MagidHost {
  // The app's root element (inside the shadow root, if there is one).
  root: HTMLElement;
  // Keyboard shortcuts (Escape skips typing) listen here.
  keyTarget: Window | HTMLElement;
  // What a story's `viewport: maximized` makes fullscreen; null: nothing.
  fullscreenTarget: HTMLElement | null;
  // Applies -mg-window-width/-height (px): to the page in the full app, to the Magid area when embedded.
  setWindowSize: (width: number | undefined, height: number | undefined) => void;
  // Fades render into this element (embedded); null: fixed over the window.
  overlayTarget: HTMLElement | null;
  // Whether Magid has a phone's width: the header starts collapsed there.
  isPhone: () => boolean;
  stylesheets: StylesheetTarget;
}

export interface MagidInstance {
  client: MagidClient;
  store: Store<MagidState>;
  prefs: Prefs;
  urlHistory: UrlHistory;
  options: ResolvedMountOptions;
  host: MagidHost;
  // The narrations being typed out now: Esc skips them before it does anything else.
  typingTexts: Set<object>;
  // Changes the server; a server the client's server freedom doesn't allow is refused (false), the server unchanged.
  setBaseUrl(url: string): boolean;
  // A reply to the story (button, `update-symbol`, '' for the current menu); the core sends it as `cmd=story-reply`.
  send(reply: string): Promise<void>;
  // Arms a story (set-xml) in the current session; it shows with the next command. Needs a session. A story the
  // client's story freedom doesn't allow is refused (false), and so is beginStory's. One armed on a server is remembered with it (the server lobby lists the last ones played).
  selectStory(xmlPath: string): Promise<boolean>;
  // Begins a story as the player chose it: opens a session if there is none, arms `xmlPath` (none: the story the server
  // started with) and shows it, leaving the server lobby. False when the story couldn't be armed.
  beginStory(xmlPath?: string): Promise<boolean>;
  // Connects: a new session opens on the server lobby where the server lets the player choose a story, and otherwise
  // goes straight into the server's story; a stored session goes on where it was.
  connect(): Promise<void>;
  // Starts the story the page's link names, without the lobby; a stored session that plays it goes on. False when the
  // client's freedom or the server doesn't allow it: the player is told, and the session is there.
  beginLinkedStory(xmlPath: string): Promise<boolean>;
  // The story-only startup: a new session starts `xmlPath` (none: the server's story), a stored one goes on.
  beginOperatorStory(xmlPath?: string): Promise<void>;
  // Holds a new session's first scene back and shows the server lobby instead, until a story is begun.
  enterLobby(): void;
  // Ends the session; the client then opens no new one by itself (no startup connect) until the player connects.
  endSession(): Promise<void>;
  addToast(message: string): void;
  // A toast for something that went wrong; the same message isn't shown twice at a time.
  addProblem(message: string): void;
  // Shows or collapses the header, and remembers it.
  setMenu(menu: MenuState): void;
  dismissToast(id: string): void;
  dispose(): void;
}

let toastCount = 0;

export function createMagidInstance(options: ResolvedMountOptions, host: MagidHost): MagidInstance {
  const prefs = createPrefs(options.storagePrefix);
  const client = new MagidClient({
    baseUrl: options.baseUrl ?? options.servers[0] ?? DEFAULT_SERVER,
    clientType: CLIENT_TYPE,
    storage: { get: (key) => prefs.get(key) || null, set: (key, value) => prefs.set(key, value) },
    disabledCommands: options.clientConfig.showResetServerButton ? [] : ['reload-xml'],
    // Streamed texts (the core's streams.ts): a server without them ignores the request and sends whole texts.
    streams: true,
  });
  // The session the page came back to, if any: another id is a new session.
  const storedSession = client.getState().sessionId;

  let openings = 0;
  const opening = async <T,>(task: () => Promise<T>): Promise<T> => {
    openings++;
    store.set({ opening: true });
    try {
      return await task();
    } finally {
      if (--openings === 0) store.set({ opening: false });
    }
  };
  const mayChooseStory = () => client.can('set-xml') && client.mayUse('choose-story');
  // A session's first answer may hold no scene: the first reply to the story ('') fetches it.
  const showScene = async () => {
    const { sessionId, elements, error, connectivityBlockedError } = client.getState();
    if (sessionId && elements.length === 0 && !error && !connectivityBlockedError) await client.send('');
  };

  const initialMenu = (): MenuState => {
    if (options.menus) return options.menus === 'minimize' ? 'reading' : 'expanded';
    const saved = prefs.get(PREF_KEYS.MENU);
    if (saved === 'expanded' || saved === 'reading') return saved;
    return host.isPhone() ? 'reading' : 'expanded';
  };

  const store = createStore<MagidState>({
    ...client.getState(), toasts: [], lobby: false, opening: false, menu: initialMenu(),
  });
  const urlHistory = createUrlHistory(prefs);
  // The client's freedoms (mount options: config.json) are enforced here, whatever a link, a saved setting or a
  // control asks for; the screens only leave out what would be refused.
  const selectStory = async (xmlPath: string) => {
    if (!storyAllowed(options, xmlPath)) return false;
    const ok = await client.selectStory(xmlPath);
    if (ok) {
      const { baseUrl, xmlList } = client.getState();
      const entry = Array.isArray(xmlList) ? xmlList.find((x) => x.path === xmlPath) : undefined;
      urlHistory.addStory(baseUrl, xmlPath, entry?.name || undefined);
    }
    return ok;
  };

  const addToast = (message: string) => {
    store.set({ toasts: [...store.get().toasts, { id: `toast-${++toastCount}`, message }] });
  };

  // The first scene with hotkeys of each story the player begins (per session and chosen story; again after a reload)
  // tells them that the story uses the keyboard. Not on a phone, nor with the hotkeys switched off. As rct's store.
  const hotkeysAnnounced = new Set<string>();
  const announceHotkeys = (state: MagidClientState) => {
    if (!state.sessionId || host.isPhone() || !storyHotkeysEnabled(prefs) || !sceneHasHotkeys(state.elements)) return;
    const story = `${state.sessionId}|${prefs.get(PREF_KEYS.STORY_XML, '')}`;
    if (hotkeysAnnounced.has(story)) return;
    hotkeysAnnounced.add(story);
    addToast(HOTKEYS_NOTICE);
  };

  const addProblem = (message: string) => {
    if (store.get().toasts.some((t) => t.message === message)) return;
    store.set({ toasts: [...store.get().toasts, { id: `toast-${++toastCount}`, message, problem: true }] });
  };
  const connect = () => {
    const open = async () => {
      const isNew = !client.getState().sessionId;
      if (isNew) store.set({ lobby: true });  // before the answer, which may hold the scene
      await client.send('');
      if (!client.getState().sessionId) {
        store.set({ lobby: false });
      } else if (!mayChooseStory()) {
        await showScene();
        store.set({ lobby: false });
      }
    };
    // with a scene on screen (Refresh) it stays there until the answer replaces it
    return client.getState().elements.length > 0 ? open() : opening(open);
  };

  const stylesheets = createStylesheetSync(host.stylesheets);
  const unsubscribers = [
    client.subscribe((state) => {
      store.set(state);
      stylesheets.sync(state.stylesheets, state.baseUrl, state.fileRequestToken ?? undefined, state.sessionId ?? undefined);
      announceHotkeys(state);
    }),
    client.on('notice', ({ message }) => addProblem(message)),
    client.on('viewport', ({ mode }) => {
      if (mode === 'maximized' && host.fullscreenTarget && !prefs.getBoolean(PREF_KEYS.VIEWPORT_IGNORE_MAXIMIZE)) {
        host.fullscreenTarget.requestFullscreen?.().catch(() => {});
      }
    }),
  ];

  return {
    client,
    store,
    prefs,
    urlHistory,
    options,
    host,
    typingTexts: new Set(),
    setBaseUrl: (url) => {
      if (!serverAllowed(options, url)) return false;
      client.setBaseUrl(url);
      return true;
    },
    send: (reply) => client.send(reply),
    selectStory,
    beginStory: (xmlPath) => opening(async () => {
      if (xmlPath && !storyAllowed(options, xmlPath)) return false;
      prefs.setBoolean(PREF_KEYS.SESSION_ENDED, false);
      if (!client.getState().sessionId) await client.send('');
      if (xmlPath) {
        if (!await selectStory(xmlPath)) return false;
        prefs.set(PREF_KEYS.STORY_XML, xmlPath);
        await client.send('');
      } else {
        await showScene();
      }
      store.set({ lobby: false });
      return true;
    }),
    connect,
    beginLinkedStory: (xmlPath) => opening(async () => {
      // the story last chosen in the session, as the core keeps it to load it again in a lost session's place
      if (storedSession && prefs.get(STORAGE_KEYS.STORY_PATH) === xmlPath) {
        await connect();
        return true;
      }
      prefs.setBoolean(PREF_KEYS.SESSION_ENDED, false);
      await client.send('');
      if (!client.getState().sessionId) return false;

      const isNew = client.getState().sessionId !== storedSession;
      const refuse = () => addProblem('The story this link opens is not offered here.');
      if (client.getState().xmlList.length === 0) await client.refreshXmlList();
      const { xmlList } = client.getState();
      const listed = xmlList.some((x) => x.path === xmlPath);
      if (!mayChooseStory()) {
        // a story-bound server plays its one story, which may be the link's
        const itsOnlyStory = listed && xmlList.length === 1;
        if (!itsOnlyStory) refuse();
        await showScene();
        return itsOnlyStory;
      }
      // Refused before it is sent: asking for a story drops the scene on screen. A list the server doesn't give
      // decides nothing.
      if (!storyAllowed(options, xmlPath) || (xmlList.length > 0 && !listed)) {
        refuse();
      } else if (await selectStory(xmlPath)) {
        await client.send('');
        return true;
      }
      if (isNew) store.set({ lobby: true });
      return false;
    }),
    beginOperatorStory: (xmlPath) => opening(async () => {
      if (client.getState().elements.length === 0) await client.send('');
      const { sessionId } = client.getState();
      if (xmlPath && sessionId && sessionId !== storedSession && mayChooseStory()
          && await selectStory(xmlPath)) {
        await client.send('');
      }
      await showScene();
    }),
    enterLobby: () => store.set({ lobby: true }),
    endSession: async () => {
      await client.endSession();
      prefs.setBoolean(PREF_KEYS.SESSION_ENDED, true);
      store.set({ lobby: false });
    },
    addToast,
    addProblem,
    setMenu: (menu) => {
      if (options.menus === 'always') return;
      prefs.set(PREF_KEYS.MENU, menu);
      store.set({ menu });
    },
    dismissToast: (id) => store.set({ toasts: store.get().toasts.filter((t) => t.id !== id) }),
    dispose() {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      client.closeStreams();
      stylesheets.clear();
    },
  };
}
