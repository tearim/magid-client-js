import { h, replaceChildren } from '../dom/h';
import { watchAll, type Ctx } from '../render/common';
import { magidLogo } from './logo';
import { serverTints } from './serverTints';

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

// "host:port" of an absolute address; a relative one (a proxy path such as /magid) as it is
function hostOf(url: string): string {
  try {
    return /^[a-z][a-z\d+.-]*:\/\//i.test(url) ? new URL(url).host : url;
  } catch {
    return url;
  }
}

// The welcome page (no server session yet) and the server lobby (a session, no story scene yet), on the UI kit as
// magid-client-rct's WelcomePage and ServerLobbyPage.

export function renderWelcomePage(
  ctx: Ctx, onConnect: () => void, onOptions: () => void, connectDisabled: boolean,
  connectTo?: (url: string, story?: string) => Promise<void>,
): HTMLElement {
  // servers connected to before, each in its own quiet hue, with the stories last played there below it (a "Default
  // story" card when none); a card's actions show on hover or keyboard focus (always on touch screens)
  const servers = ctx.magid.urlHistory.entries();
  const tints = serverTints(servers.map((server) => server.url));
  const button = (cls: string, text: string, aria: string, click: () => void) => h('button', {
    type: 'button', class: `mg-btn mg-btn--sm mg-ghost ${cls}`, disabled: connectDisabled,
    attrs: { 'aria-label': aria }, on: { click },
  }, text);
  const serverList = servers.length > 0 && connectTo
    ? h('ul', { class: 'mg-welcome-servers', attrs: { 'aria-label': 'Servers you connected to before' } },
      ...servers.map(({ url, name, stories }, i) => {
        const label = name ?? hostOf(url);
        const cat = String(tints[i]);
        return h('li', { class: 'mg-tint mg-welcome-serverGroup', attrs: { 'data-cat': cat } },
          h('div', { class: 'mg-card mg-card--hover mg-tint mg-welcome-server', attrs: { 'data-cat': cat } },
            h('span', { class: 'mg-welcome-serverName' }, label,
              name ? h('span', { class: 'mg-welcome-serverHost' }, `@${hostOf(url)}`) : null),
            h('span', { class: 'mg-welcome-actions' },
              button('mg-btn--neutral', 'Connect', `Connect to ${label}`, () => void connectTo(url))),
          ),
          h('ul', { class: 'mg-welcome-stories', attrs: { 'aria-label': `Stories played on ${label}` } },
            ...(stories.length > 0 ? stories : [null]).map((story) => {
              const title = story ? story.name || fileName(story.path) : 'Default story';
              return h('li', { class: 'mg-card mg-card--hover mg-welcome-story' },
                h('span', { class: 'mg-welcome-storyName' }, title,
                  h('span', { class: 'mg-welcome-storyFile' }, story ? story.path : 'the one the server starts with')),
                h('span', { class: 'mg-welcome-actions' },
                  button('mg-btn--confirm', 'Play', `Play ${title} on ${label}`, () => void connectTo(url, story?.path))),
              );
            })),
        );
      }))
    : null;

  const card = h('div', { class: 'mg-welcome-card' });
  watchAll(ctx, [(s) => s.serverName, (s) => s.serverDescription, (s) => s.serverIcon], () => {
    const { serverName, serverDescription, serverIcon } = ctx.magid.store.get();
    replaceChildren(card,
      serverIcon
        ? h('img', { src: serverIcon, class: 'mg-welcome-serverIcon', alt: '', attrs: { 'aria-hidden': 'true' } })
        : magidLogo('xml', 'mg-welcome-logo'),
      h('h1', { class: 'mg-welcome-title' }, serverName ?? 'Welcome to the Magid Client'),
      serverDescription ? h('p', { class: 'mg-welcome-body' }, serverDescription) : null,
      h('p', { class: 'mg-welcome-body' },
        'Press ',
        h('button', {
          type: 'button', class: 'mg-btn mg-btn--sm mg-ghost mg-btn--neutral', disabled: connectDisabled,
          on: { click: onConnect },
        }, 'Connect'),
        ' to connect to a Magid server. Press ',
        h('button', { type: 'button', class: 'mg-btn mg-btn--sm mg-ghost mg-btn--neutral', on: { click: onOptions } }, 'Options'),
        ' if you need to set the server address.',
      ),
      serverList,
      h('p', { class: 'mg-card mg-msg mg-msg--warning mg-welcome-warning' },
        h('span', { class: 'mg-msg__icon', attrs: { 'aria-hidden': 'true' } }, '⚠'),
        'Be careful with unknown servers — they can contain malicious content.',
      ),
    );
  });
  return h('div', { class: 'mg-welcome-root mg-chrome' }, card);
}

export function renderLobbyPage(ctx: Ctx, onConnect: () => void, connectDisabled: boolean): HTMLElement {
  const card = h('div', { class: 'mg-card mg-lobby-card' });
  watchAll(ctx, [
    (s) => s.sessionId, (s) => s.serverName, (s) => s.serverVersion, (s) => s.serverDescription, (s) => s.serverIcon,
    (s) => s.xmlList,
  ], () => {
    const { sessionId, serverName, serverVersion, serverDescription, serverIcon, xmlList } = ctx.magid.store.get();
    const storyCount = Array.isArray(xmlList) ? xmlList.length : 0;
    replaceChildren(card,
      serverIcon
        ? h('img', { src: serverIcon, class: 'mg-lobby-icon', alt: '', attrs: { 'aria-hidden': 'true' } })
        : magidLogo('plain', 'mg-lobby-logo'),
      h('div', { class: 'mg-lobby-nameRow' },
        h('h1', { class: 'mg-lobby-name' }, serverName ?? 'Magid Server'),
        serverVersion ? h('span', { class: 'mg-badge' }, `v${serverVersion}`) : null,
      ),
      serverDescription ? h('p', { class: 'mg-lobby-description' }, serverDescription) : null,
      h('hr', { class: 'mg-lobby-divider' }),
      storyCount > 0
        ? h('p', { class: 'mg-lobby-storyInfo' },
          h('span', { class: 'mg-lobby-storyCount' }, String(storyCount)),
          ` ${storyCount === 1 ? 'story' : 'stories'} available`)
        : h('p', { class: 'mg-lobby-noStories' }, 'This server unfortunately does not have any stories.'),
      // Connect only when no session is active; with one, a hint.
      !sessionId
        ? h('button', { class: 'mg-btn mg-ghost mg-btn--neutral', disabled: connectDisabled, on: { click: onConnect } }, 'Connect')
        : null,
      sessionId && storyCount > 0
        ? h('p', { class: 'mg-lobby-hint' }, 'Open ', h('strong', null, 'Options'), ' to select and arm a story.')
        : null,
    );
  });
  return h('div', { class: 'mg-lobby-root mg-chrome' }, card);
}
