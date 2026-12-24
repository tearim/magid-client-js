import { applyImpliedClasses } from '@magiden/client-core';
import { h, replaceChildren } from '../dom/h';
import { DEFAULT_SERVER, serverAllowed, storyAllowed } from '../options';
import { PREF_KEYS, shortcutsEnabled } from '../prefs';
import type { MagidState, MenuState } from '../instance';
import { childCtx, watch, watchAll, type Ctx } from '../render/common';
import { renderMagidRoot } from '../render/root';
import { menuHint, menuToggle, type MenuStatus } from './menu';
import { renderOptionsDialog } from './options';
import { renderLobbyPage, renderWelcomePage } from './pages';
import { listenToShortcuts } from './shortcuts';
import { renderStatsDashboard } from './stats';
import { renderToasts } from './toasts';

// The app shell (magid-client-rct's App.tsx). Which screen shows depends on the state, not on routing:
// welcome (no session) → lobby (session, no scene) → the story (elements to render). With chrome 'story' (embedded)
// only the story, the blocked banner and toasts.
export function renderApp(ctx: Ctx): HTMLElement {
  const { magid } = ctx;
  const { prefs, store, options } = magid;

  const status = h('span', { class: 'mg-app-statusMsg' });
  let clearStatus = () => {};
  const showMessage = (text: string, durationMs = 5000) => {
    status.textContent = text;
    status.hidden = !text;
    clearStatus();
    clearStatus = ctx.scope.timeout(() => { status.textContent = ''; status.hidden = true; }, durationMs);
  };
  status.hidden = true;
  // Server errors go to the status bar; where no status bar is on screen, they are a notice.
  watch(ctx, (s) => s.error, (error) => {
    if (!error) return;
    showMessage(error);
    const { elements, menu, connected } = store.get();
    if (options.chrome === 'story' ? elements.length > 0 : menu === 'reading') {
      magid.addProblem(connected ? error : `Connection lost: ${error}`);
    }
  });

  const connectDisabled = () => !!store.get().connectivityBlockedError && !prefs.getBoolean(PREF_KEYS.DEBUG_ALWAYS_ALLOW_CONNECTIVITY);
  // Connect: opens a session (the instance's connect); with one, the current scene is fetched again.
  const connect = () => {
    prefs.setBoolean(PREF_KEYS.SESSION_ENDED, false);
    void magid.connect();
  };
  const handleConnect = () => {
    if (!store.get().baseUrl) openOptions(true);
    else connect();
  };

  // A remembered server (client lobby): connect to it.
  const connectTo = (url: string) => {
    if (!magid.setBaseUrl(url)) return;
    prefs.set(PREF_KEYS.SERVER_ADDRESS, url);
    connect();
  };

  // The menu's classes (implied ones too) also go on <main>, as story CSS expects.
  const main = h('main', { class: 'mg-app-main' });
  watchAll(ctx, [(s) => s.menuClass, (s) => s.envVars, (s) => s.lobby, (s) => s.menu], () => {
    const { menuClass, envVars, lobby, menu } = store.get();
    main.className = ['mg-app-main', options.chrome === 'full' && menu === 'reading' && 'mg-app-mainReading', !lobby && applyImpliedClasses(menuClass, envVars)].filter(Boolean).join(' ');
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

  // The screen is rebuilt when what it shows changes: another scene (the core's sceneSerial: an update of the scene,
  // an async input's, is no new scene; render/root.ts shows it in place), or another page.
  let screen: Ctx | undefined;
  const screenKey = (s: MagidState): string =>
    s.opening && (options.chrome !== 'story' || s.elements.length === 0) ? 'none'
    : s.lobby && s.serverConnected && options.chrome !== 'story' ? 'lobby'
    : s.elements.length > 0 ? `scene:${s.sceneSerial}`
      : s.isLoading ? 'none'
        : options.chrome === 'story' ? 'status'
          : `${s.serverConnected ? 'lobby' : 'welcome'}:${connectDisabled()}`;

  // An exception in the scene, while it is built or later (its timers, its watchers), shows an error line in its place
  // (React's error boundary in magid-client-rct); the header stays, so the player can Refresh or End session, and the
  // next scene replaces it.
  const showStoryError = (error: unknown) => {
    console.error('[magid] the scene could not be shown', error);
    screen?.scope.dispose();
    screen = childCtx(ctx);
    const message = error instanceof Error ? error.message : String(error ?? '');
    const retry = h('button', {
      type: 'button', class: 'mg-btn mg-btn--sm mg-ghost mg-btn--neutral',
      on: { click: () => { void magid.send(''); } },
    }, 'Show the scene again');
    watch(screen, (s) => s.isLoading, (isLoading) => { retry.disabled = isLoading; });
    replaceChildren(main, h('div', { class: 'magid-story-error mg-app-storyStatus', attrs: { role: 'alert' } },
      h('p', null, `This scene could not be shown${message ? `: ${message}` : '.'}`),
      retry));
  };

  watch(ctx, screenKey, (key) => {
    screen?.scope.dispose();
    screen = childCtx(ctx);
    const isScene = key.startsWith('scene:');
    if (isScene) screen.scope.catchErrors(showStoryError);
    let content: Node | null;
    try {
      content = isScene ? renderMagidRoot(screen, store.get().elements)
        : key === 'none' ? null
          : key === 'status' ? storyStatus(screen)
            : key.startsWith('lobby') ? renderLobbyPage(screen)
              : renderWelcomePage(screen, handleConnect, () => openOptions(), connectDisabled(), connectTo);
    } catch (e) {
      if (isScene) { showStoryError(e); return; }
      // A renderer bug must not break the client's state updates; show what is known instead of nothing.
      console.error('[magid] Rendering failed', e);
      content = h('div', { class: 'mg-app-storyStatus' }, 'This part of the story could not be shown.');
    }
    replaceChildren(main, content);
  });

  const shell = h('div', { class: 'mg-app-shell' });
  const dialogs = h('div');
  let dialogOpen = false;
  const openOptions = (focusOnUrl = false) => {
    dialogOpen = true;
    const dialog = childCtx(ctx);
    const close = () => { dialogOpen = false; dialog.scope.dispose(); replaceChildren(dialogs); };
    replaceChildren(dialogs, renderOptionsDialog(dialog, {
      onBaseUrlChange: (url) => { magid.setBaseUrl(url); },
      onClose: close,
      onMessage: showMessage,
      onOpenStats: () => { close(); openStats(); },
      focusOnUrl,
    }));
  };
  const openStats = () => {
    dialogOpen = true;
    const dashboard = childCtx(ctx);
    const close = () => { dialogOpen = false; dashboard.scope.dispose(); replaceChildren(dialogs); };
    replaceChildren(dialogs, renderStatsDashboard(dashboard, close));
  };

  if (options.chrome === 'story') {
    startStory(ctx);
    replaceChildren(shell, banner, main, renderToasts(ctx));
    return shell;
  }

  const header = renderHeader(ctx, status, handleConnect, connectDisabled, () => openOptions());
  listenToShortcuts(ctx, { ...header.menu, openOptions: () => openOptions(), dialogOpen: () => dialogOpen });
  replaceChildren(shell, header.element, banner, main, dialogs, renderToasts(ctx));
  startApp(ctx);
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
): { element: HTMLElement; menu: { toggleMenu?: () => void; collapseMenu?: () => void } } {
  const { client, store, options, prefs, host } = ctx.magid;
  const spinner = h('span', { class: 'mg-app-spinner', attrs: { 'aria-label': 'Loading' } });
  const statusNow = (): MenuStatus => {
    const { connected, connectivityBlockedError } = store.get();
    return connectivityBlockedError ? 'error' : connected ? 'online' : 'offline';
  };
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
    if (!sessionId || !options.clientConfig.showEndSessionButton || options.serverFreedom === 'bound') { replaceChildren(endSession); return; }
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
    const { isLoading, connectivityBlockedError } = store.get();
    spinner.hidden = !isLoading;
    conn.dataset.state = statusNow();
    conn.textContent = { online: 'Online', offline: 'Offline', error: 'Error' }[statusNow()];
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

  // the UI kit's header (magid-ui-kit.md §5.6, §13), as magid-client-rct's App.tsx
  const optionsButton = h('button', {
    class: 'mg-btn mg-ghost mg-btn--neutral', attrs: { 'aria-haspopup': 'dialog' }, on: { click: onOptions },
  }, icon(ICON_OPTIONS), 'Options');
  const actionsId = `mg-header-actions-${++headerCount}`;
  const element = h('header', { class: 'mg-header mg-chrome' },
    h('div', { class: 'mg-header__group', id: actionsId },
      optionsButton, status, spinner, h('div', { class: 'mg-header__actions' }, reset, connect, endSession)),
    conn,
  );

  // The menu: the toggle moves between the header and the story's corner, where it floats beside the shell (the
  // container of the kit's container queries may hold fixed elements back). When the focus was in the part that goes, it
  // stays with the toggle.
  const menuFixed = options.menus === 'always';
  const changeMenu = (next: MenuState) => {
    if (next === store.get().menu) return;
    const focused = (host.root.getRootNode() as Document | ShadowRoot).activeElement;
    const takeFocus = !!focused && (element.contains(focused) || focused === toggle.element);
    element.toggleAttribute('data-opened', next === 'expanded');
    ctx.magid.setMenu(next);
    if (takeFocus) toggle.element.focus();
  };
  const toggleMenu = () => changeMenu(store.get().menu === 'reading' ? 'expanded' : 'reading');
  const toggle = menuToggle(actionsId, toggleMenu);
  let hint: Ctx | undefined;
  ctx.scope.add(() => toggle.element.remove());
  watchAll(ctx, [(s) => s.menu, (s) => s.connected, (s) => s.connectivityBlockedError], () => {
    const { menu } = store.get();
    const shortcuts = shortcutsEnabled(prefs);
    if (shortcuts) optionsButton.setAttribute('aria-keyshortcuts', 'O Alt+O');
    else optionsButton.removeAttribute('aria-keyshortcuts');
    optionsButton.title = shortcuts ? 'Options (O)' : '';
    element.dataset.menu = menu;
    if (menuFixed) return;
    toggle.show(menu === 'expanded', statusNow(), shortcuts);
    const place = menu === 'reading' ? host.root : element;
    if (toggle.element.parentNode === place) return;
    place.appendChild(toggle.element);
    hint?.scope.dispose();
    hint = undefined;
    if (menu === 'reading') {
      hint = childCtx(ctx);
      menuHint(hint);
    }
  });

  return { element, menu: menuFixed ? {} : { toggleMenu, collapseMenu: () => changeMenu('reading') } };
}

let headerCount = 0;

// The header's button icons (16×16, stroked in the button's colour), the same paths as rct's.
// Options: sliders; a circle is a path of two arcs here.
const ICON_OPTIONS = ['M2 4h6M11 4h3M2 12h3M8 12h6', 'M8 4a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0', 'M5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0'];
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

// The story the page's link asks for. On a reload it isn't begun again: the session, or its end, stays as the player
// left it.
function linkedStory({ magid: { store, prefs, options } }: Ctx): string | undefined {
  const settled = store.get().sessionId || prefs.getBoolean(PREF_KEYS.SESSION_ENDED);
  return options.reloaded && settled ? undefined : options.linkStory;
}

// Startup of the full chrome: the link's story, or the saved one when "Auto-load XML on startup" is on.
function startApp(ctx: Ctx): void {
  const { magid } = ctx;
  const { client, prefs, options, store } = magid;
  // A server the app was mounted with (the page link's) wins over the saved one and is saved, so the options show it
  // and the next visit without the parameter keeps it.
  // With closed servers, a saved server outside the pool gives way to the pool's first.
  if (options.baseUrl) prefs.set(PREF_KEYS.SERVER_ADDRESS, options.baseUrl);
  const savedUrl = prefs.get(PREF_KEYS.SERVER_ADDRESS, options.defaultServer ?? DEFAULT_SERVER);
  magid.setBaseUrl(serverAllowed(options, savedUrl) ? savedUrl : options.servers[0]);

  const linked = linkedStory(ctx);
  void (async () => {
    if (linked) {
      await magid.beginLinkedStory(linked);
      return;
    }
    // A bound server always auto-connects; it has no welcome page to wait at.
    // After End session the client opens no session by itself: the welcome page waits for Connect.
    if (prefs.getBoolean(PREF_KEYS.SESSION_ENDED) && options.serverFreedom !== 'bound') return;
    const storyXml = prefs.get(PREF_KEYS.STORY_XML);
    if (prefs.getBoolean(PREF_KEYS.STARTUP_ARM_XML) && storyXml && storyAllowed(options, storyXml)) {
      if (store.get().sessionId) await client.send('');  // the stored session may be gone; this replaces it
      if (await magid.beginStory(storyXml)) return;
      magid.addProblem('Failed to load saved XML');
    }
    await magid.connect();
  })();
}

// Startup of the story-only chrome: the operator (or the link) chose server and story; a stored session resumes where
// the player left off, and only a new session loads the story: with closed stories and none named, the first of them.
function startStory(ctx: Ctx): void {
  const { magid } = ctx;
  const { prefs, options } = magid;
  const savedServer = options.mode === 'app' ? prefs.get(PREF_KEYS.SERVER_ADDRESS) : '';
  magid.setBaseUrl(options.baseUrl ?? options.servers[0] ?? options.defaultServer ?? (savedServer || DEFAULT_SERVER));
  const linked = linkedStory(ctx);
  void (async () => {
    if (linked && await magid.beginLinkedStory(linked)) return;
    await magid.beginOperatorStory(options.story ?? options.stories?.[0]);
  })();
}
