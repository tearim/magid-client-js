import { applyImpliedClasses, type ParsedElement } from '@magiden/client-core';
import { h, replaceChildren } from '../dom/h';
import { DEFAULT_SERVER } from '../options';
import { PREF_KEYS } from '../prefs';
import type { MagidState } from '../instance';
import { childCtx, watch, watchAll, type Ctx } from '../render/common';
import { renderMagidRoot } from '../render/root';
import { renderOptionsDialog } from './options';
import { renderLobbyPage, renderWelcomePage } from './pages';
import { renderStatsDashboard } from './stats';
import { renderToasts } from './toasts';

// The app shell (magid-client-rct's App.tsx). Which screen shows depends on the state, not on routing:
// welcome (no session) → lobby (session, no scene) → the story (elements to render). With chrome 'story' (embedded)
// only the story, the blocked banner and toasts.
export function renderApp(ctx: Ctx): HTMLElement {
  const { magid } = ctx;
  const { client, prefs, store, options } = magid;

  const status = h('span', { class: 'mg-app-statusMsg' });
  let clearStatus = () => {};
  const showMessage = (text: string, durationMs = 5000) => {
    status.textContent = text;
    status.hidden = !text;
    clearStatus();
    clearStatus = ctx.scope.timeout(() => { status.textContent = ''; status.hidden = true; }, durationMs);
  };
  status.hidden = true;
  watch(ctx, (s) => s.error, (error) => { if (error) showMessage(error); });

  const connectDisabled = () => !!store.get().connectivityBlockedError && !prefs.getBoolean(PREF_KEYS.DEBUG_ALWAYS_ALLOW_CONNECTIVITY);
  // Connect: without a session, a new one opens on the server lobby, where the player picks the story (the server's
  // first scene waits behind it); with one, the current scene is fetched again.
  const connect = () => {
    prefs.setBoolean(PREF_KEYS.SESSION_ENDED, false);
    if (!store.get().sessionId) magid.enterLobby();
    void client.send('');
  };
  const handleConnect = () => {
    if (!store.get().baseUrl) openOptions(true);
    else connect();
  };

  // A remembered server (client lobby): connect to it.
  const connectTo = (url: string) => {
    prefs.set(PREF_KEYS.SERVER_ADDRESS, url);
    client.setBaseUrl(url);
    connect();
  };

  // The menu's classes (implied ones too) also go on <main>, as story CSS expects.
  const main = h('main', { class: 'mg-app-main' });
  watchAll(ctx, [(s) => s.menuClass, (s) => s.envVars, (s) => s.lobby], () => {
    const { menuClass, envVars, lobby } = store.get();
    main.className = ['mg-app-main', !lobby && applyImpliedClasses(menuClass, envVars)].filter(Boolean).join(' ');
  });

  const banner = h('div', { class: 'mg-app-blockedBanner', attrs: { role: 'alert' } });
  watch(ctx, (s) => s.connectivityBlockedError, (blocked) => {
    banner.hidden = !blocked || prefs.getBoolean(PREF_KEYS.DEBUG_ALWAYS_ALLOW_CONNECTIVITY);
    replaceChildren(banner, ...(blocked ? [h('strong', null, `[${blocked.code}]`), ` ${blocked.message}`] : []));
  });

  // The story-only chrome's line while there is nothing to render: the status message (errors) or "Loading…".
  const storyStatus = (screenCtx: Ctx) => {
    const line = h('div', { class: 'mg-app-storyStatus' });
    const show = () => { line.textContent = status.textContent || (store.get().isLoading ? 'Loading…' : ''); };
    show();
    const observer = new MutationObserver(show);
    observer.observe(status, { childList: true, characterData: true, subtree: true });
    screenCtx.scope.add(() => observer.disconnect());
    return line;
  };

  // The screen is rebuilt when what it shows changes: a new batch of elements (every response), or another page.
  let screen: Ctx | undefined;
  const screenKey = (s: MagidState): ParsedElement[] | string =>
    s.lobby && s.serverConnected && options.chrome !== 'story' ? 'lobby'
    : s.elements.length > 0 ? s.elements
      : s.isLoading ? 'none'
        : options.chrome === 'story' ? 'status'
          : `${s.serverConnected ? 'lobby' : 'welcome'}:${connectDisabled()}`;
  watch(ctx, screenKey, (key) => {
    screen?.scope.dispose();
    screen = childCtx(ctx);
    let content: Node | null;
    try {
      content = typeof key !== 'string' ? renderMagidRoot(screen, key)
        : key === 'none' ? null
          : key === 'status' ? storyStatus(screen)
            : key.startsWith('lobby') ? renderLobbyPage(screen)
              : renderWelcomePage(screen, handleConnect, () => openOptions(), connectDisabled(), connectTo);
    } catch (e) {
      // A renderer bug must not break the client's state updates; show what is known instead of nothing.
      console.error('[magid] Rendering failed', e);
      content = h('div', { class: 'mg-app-storyStatus' }, 'This part of the story could not be shown.');
    }
    replaceChildren(main, content);
  });

  const shell = h('div', { class: 'mg-app-shell' });
  const dialogs = h('div');
  const openOptions = (focusOnUrl = false) => {
    const dialog = childCtx(ctx);
    const close = () => { dialog.scope.dispose(); replaceChildren(dialogs); };
    replaceChildren(dialogs, renderOptionsDialog(dialog, {
      onBaseUrlChange: (url) => client.setBaseUrl(url),
      onClose: close,
      onMessage: showMessage,
      onOpenStats: () => { close(); openStats(); },
      focusOnUrl,
    }));
  };
  const openStats = () => {
    const dashboard = childCtx(ctx);
    const close = () => { dashboard.scope.dispose(); replaceChildren(dialogs); };
    replaceChildren(dialogs, renderStatsDashboard(dashboard, close));
  };

  if (options.chrome === 'story') {
    startStory(ctx);
    replaceChildren(shell, banner, main, renderToasts(ctx));
    return shell;
  }

  replaceChildren(shell, renderHeader(ctx, status, handleConnect, connectDisabled, () => openOptions()), banner, main, dialogs, renderToasts(ctx));
  startApp(ctx, showMessage);
  // Save the URL to history once a session is established, with the server's name once it is known.
  watch(ctx, (s) => s.sessionId, (sessionId) => { if (sessionId) magid.urlHistory.add(store.get().baseUrl); });
  watchAll(ctx, [(s) => s.sessionId, (s) => s.serverName], () => {
    const { sessionId, serverName, baseUrl } = store.get();
    if (sessionId && serverName) magid.urlHistory.setName(baseUrl, serverName);
  });
  return shell;
}

function renderHeader(
  ctx: Ctx, status: HTMLElement, onConnect: () => void, connectDisabled: () => boolean, onOptions: () => void,
): HTMLElement {
  const { client, store, options } = ctx.magid;
  const spinner = h('span', { class: 'mg-app-spinner', attrs: { 'aria-label': 'Loading' } });
  const conn = h('span', { class: 'mg-status mg-header__status', attrs: { role: 'status' } });
  const reset = h('button', {
    class: 'mg-btn mg-ghost mg-btn--warm', title: "Load the story's file again and start it from the beginning",
    on: { click: async () => { await client.resetStory(); await client.send(''); } },
  }, icon(ICON_RESTART), 'Restart story');
  // with a session it fetches the current scene again; without one it opens one (the server lobby)
  const connect = h('button', { class: 'mg-btn mg-ghost mg-btn--neutral', on: { click: onConnect } });
  connect.hidden = !options.clientConfig.showConnectButton;
  const endSession = h('span', { class: 'mg-app-endSession' });

  let confirming = false;
  const showEndSession = () => {
    const { sessionId, isLoading } = store.get();
    if (!sessionId || !options.clientConfig.showEndSessionButton) { replaceChildren(endSession); return; }
    replaceChildren(endSession, confirming
      ? h('span', { class: 'mg-app-endSessionConfirm' },
        'End session?',
        h('button', {
          class: 'mg-btn mg-btn--sm mg-ghost mg-btn--danger', disabled: isLoading,
          on: { click: () => { confirming = false; showEndSession(); void ctx.magid.endSession(); } },
        }, 'Yes'),
        h('button', {
          class: 'mg-btn mg-btn--sm mg-ghost mg-btn--neutral',
          on: { click: () => { confirming = false; showEndSession(); } },
        }, 'No'))
      : h('button', {
        class: 'mg-btn mg-ghost mg-btn--danger', disabled: isLoading,
        on: { click: () => { confirming = true; showEndSession(); } },
      }, icon(ICON_END), 'End session'));
  };

  watchAll(ctx, [(s) => s.isLoading, (s) => s.connected, (s) => s.allowedCommands, (s) => s.sessionId, (s) => s.connectivityBlockedError], () => {
    const { isLoading, connected, connectivityBlockedError } = store.get();
    spinner.hidden = !isLoading;
    conn.dataset.state = connected ? 'online' : 'offline';
    conn.textContent = connected ? 'Online' : 'Offline';
    // the server's allowed-commands (can) and the caller's categories (mayUse) must both allow a control
    reset.hidden = !(client.can('reload-xml') && client.mayUse('restart'));
    reset.disabled = isLoading;
    const { sessionId } = store.get();
    replaceChildren(connect, ...(sessionId ? [icon(ICON_REFRESH), 'Refresh'] : [icon(ICON_CONNECT), 'Connect']));
    connect.disabled = isLoading || connectDisabled();
    connect.title = connectDisabled() ? connectivityBlockedError?.message ?? ''
      : sessionId ? 'Fetch the current scene again' : '';
    showEndSession();
  });

  // the UI kit's header (magid-ui-kit.md §5.10), as magid-client-rct's App.tsx
  return h('header', { class: 'mg-header mg-chrome' },
    h('button', {
      class: 'mg-btn mg-ghost mg-btn--neutral', attrs: { 'aria-haspopup': 'dialog' }, on: { click: onOptions },
    }, icon(ICON_OPTIONS, 1.5), 'Options'),
    conn, status, spinner,
    h('div', { class: 'mg-header__actions' }, reset, connect, endSession),
  );
}

// The header's button icons (16×16, stroked in the button's colour), the same paths as rct's.
const ICON_OPTIONS = ['M2 4h12M2 8h12M2 12h12'];
const ICON_RESTART = ['M4 3v10', 'M12.5 3.5 6.5 8l6 4.5z'];
const ICON_REFRESH = ['M13 8a5 5 0 1 1-1.5-3.55', 'M13 2.5v3h-3'];
const ICON_CONNECT = ['M6 2v3M10 2v3', 'M4.5 5h7v2.5a3.5 3.5 0 0 1-7 0z', 'M8 11v3'];
const ICON_END = ['M8 2v6', 'M4.6 4.6a5 5 0 1 0 6.8 0'];

function icon(paths: string[], strokeWidth = 1.6): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({
    class: 'mg-btn__icon', viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': String(strokeWidth),
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  })) svg.setAttribute(k, v);
  for (const d of paths) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

// Startup of the full chrome: the saved server, and the saved story when "Auto-load XML on startup" is on.
function startApp(ctx: Ctx, showMessage: (text: string) => void): void {
  const { client, prefs, options } = ctx.magid;
  // A server the app was mounted with (the page link's magidServer) wins over the saved one and is saved, so the
  // options show it and the next visit without the parameter keeps it.
  if (options.baseUrl) prefs.set(PREF_KEYS.SERVER_ADDRESS, options.baseUrl);
  client.setBaseUrl(prefs.get(PREF_KEYS.SERVER_ADDRESS, DEFAULT_SERVER));
  // A bound server always auto-connects; it has no welcome page to wait at.
  // After End session the client opens no session by itself: the welcome page waits for Connect.
  if (prefs.getBoolean(PREF_KEYS.SESSION_ENDED) && options.serverFreedom !== 'bound') return;
  void (async () => {
    const armXml = prefs.getBoolean(PREF_KEYS.STARTUP_ARM_XML);
    const storyXml = prefs.get(PREF_KEYS.STORY_XML);
    if (armXml && storyXml) {
      await client.send('');
      if (!(await ctx.magid.selectStory(storyXml))) showMessage('Failed to load saved XML');
    }
    void client.send('');
  })();
}

// Startup of the story-only chrome: the operator chose server and story (mount options); a stored session resumes
// where the player left off, and only a new session (none stored, or the stored one expired) loads the story.
function startStory(ctx: Ctx): void {
  const { client, store, options } = ctx.magid;
  client.setBaseUrl(options.baseUrl ?? DEFAULT_SERVER);
  void (async () => {
    const storedSession = store.get().sessionId;
    await client.send('');
    const newSession = !storedSession || store.get().sessionId !== storedSession;
    if (options.story && newSession && await ctx.magid.selectStory(options.story)) await client.send('');
  })();
}
