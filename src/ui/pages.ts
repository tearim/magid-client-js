import { h, replaceChildren, type Child } from '../dom/h';
import { watchAll, type Ctx } from '../render/common';
import { normalizeServer, storyAllowed } from '../options';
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

// The client lobby (welcome page: the servers) and the server lobby (the stories to begin there), on the UI kit as
// magid-client-rct's WelcomePage and ServerLobbyPage.

export function renderWelcomePage(
  ctx: Ctx, onConnect: () => void, onOptions: () => void, connectDisabled: boolean,
  connectTo?: (url: string) => void,
): HTMLElement {
  // servers connected to before, each in its own quiet hue; a card's Connect shows on hover or keyboard focus (always
  // on touch screens). Their stories are listed in the server lobby.
  // With closed or bound servers (config.json) they are the client's own, each with the name its session announced, if it
  // has been visited: there is no address to set and no unknown server to warn about.
  const visited = ctx.magid.urlHistory.entries();
  const serversFixed = ctx.magid.options.serverFreedom !== 'open';
  const servers = serversFixed
    ? ctx.magid.options.servers.map((url) => visited.find((entry) => normalizeServer(entry.url) === url) ?? { url, name: undefined })
    : visited;
  const tints = serverTints(servers.map((server) => server.url));
  const serverList = servers.length > 0 && connectTo
    ? h('ul', { class: 'mg-welcome-servers', attrs: { 'aria-label': serversFixed ? 'Servers' : 'Servers you connected to before' } },
      ...servers.map(({ url, name }, i) => {
        const label = name ?? hostOf(url);
        return h('li', { class: 'mg-card mg-card--hover mg-tint mg-welcome-server', attrs: { 'data-cat': String(tints[i]) } },
          h('span', { class: 'mg-welcome-serverName' }, label,
            name ? h('span', { class: 'mg-welcome-serverHost' }, `@${hostOf(url)}`) : null),
          h('span', { class: 'mg-welcome-actions' },
            h('button', {
              type: 'button', class: 'mg-btn mg-btn--sm mg-ghost mg-btn--neutral', disabled: connectDisabled,
              attrs: { 'aria-label': `Connect to ${label}` }, on: { click: () => connectTo(url) },
            }, 'Connect')),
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
      servers.length > 1 && serversFixed ? h('p', { class: 'mg-welcome-body' }, 'Choose a server to connect to.')
      : h('p', { class: 'mg-welcome-body' },
        'Press ',
        h('button', {
          type: 'button', class: 'mg-btn mg-btn--sm mg-ghost mg-btn--neutral', disabled: connectDisabled,
          on: { click: onConnect },
        }, 'Connect'),
        ...(serversFixed ? [' to connect.'] : [
          ' to connect to a Magid server. Press ',
          h('button', { type: 'button', class: 'mg-btn mg-btn--sm mg-ghost mg-btn--neutral', on: { click: onOptions } }, 'Options'),
          ' if you need to set the server address.',
        ]),
      ),
      serverList,
      serversFixed ? null : h('p', { class: 'mg-card mg-msg mg-msg--warning mg-welcome-warning' },
        h('span', { class: 'mg-msg__icon', attrs: { 'aria-hidden': 'true' } }, '⚠'),
        'Be careful with unknown servers — they can contain malicious content.',
      ),
    );
  });
  return h('div', { class: 'mg-welcome-root mg-chrome' }, card);
}

// One story: its name and file; ▶ Begin shows on hover and keyboard focus (always on touch screens).
function storyCard(title: string, detail: string, onBegin: () => void, disabled: boolean): HTMLElement {
  return h('li', { class: 'mg-card mg-card--hover mg-lobby-story' },
    h('span', { class: 'mg-lobby-storyName' }, title, h('span', { class: 'mg-lobby-storyFile' }, detail)),
    h('span', { class: 'mg-lobby-actions' },
      h('button', {
        type: 'button', class: 'mg-btn mg-btn--sm mg-ghost mg-btn--confirm', disabled,
        attrs: { 'aria-label': `Begin ${title}` }, on: { click: onBegin },
      }, '▶ Begin')),
  );
}

// The server lobby: who the server is, and the stories to begin there: the one the server starts with, the last five
// played on it, then all it lists (the last two only where the player may choose a story). A new session waits here;
// its first scene shows when the player begins the default story. With the client's stories closed (config.json), it
// offers only those the server lists, and not the default story, which may be another.
export function renderLobbyPage(ctx: Ctx): HTMLElement {
  const { magid } = ctx;
  const root = h('div', { class: 'mg-lobby-root mg-chrome' });
  const section = (id: string, title: Child[], ...content: Child[]) =>
    h('section', { class: 'mg-lobby-section', attrs: { 'aria-labelledby': id } },
      h('h2', { id, class: 'mg-lobby-sectionTitle' }, ...title), ...content);
  watchAll(ctx, [
    (s) => s.baseUrl, (s) => s.serverName, (s) => s.serverVersion, (s) => s.serverDescription, (s) => s.serverIcon,
    (s) => s.xmlList, (s) => s.isLoading, (s) => s.allowedCommands,
  ], () => {
    const { baseUrl, serverName, serverVersion, serverDescription, serverIcon, xmlList, isLoading } = magid.store.get();
    const canChoose = magid.client.can('set-xml') && magid.client.mayUse('choose-story');
    const servers = magid.urlHistory.entries();
    const here = servers.findIndex((server) => server.url === baseUrl);
    const tint = here >= 0 ? serverTints(servers.map((server) => server.url))[here] : undefined;
    const closedStories = !!magid.options.stories;
    const played = (here >= 0 ? servers[here].stories : []).filter((story) => storyAllowed(magid.options, story.path));
    const stories = (Array.isArray(xmlList) ? xmlList : []).filter((story) => storyAllowed(magid.options, story.path));
    const begin = (path?: string) => () => void magid.beginStory(path);

    replaceChildren(root,
      h('div', {
        class: ['mg-card', tint !== undefined && 'mg-tint', 'mg-lobby-card'],
        attrs: { 'data-cat': tint !== undefined ? String(tint) : undefined },
      },
        serverIcon
          ? h('img', { src: serverIcon, class: 'mg-lobby-icon', alt: '', attrs: { 'aria-hidden': 'true' } })
          : magidLogo('plain', 'mg-lobby-logo'),
        h('div', { class: 'mg-lobby-nameRow' },
          h('h1', { class: 'mg-lobby-name' }, serverName ?? 'Magid Server'),
          serverVersion ? h('span', { class: 'mg-badge' }, `v${serverVersion}`) : null,
        ),
        serverDescription ? h('p', { class: 'mg-lobby-description' }, serverDescription) : null,
      ),
      closedStories && canChoose ? null : section('mg-lobby-start', ['Begin'],
        h('ul', { class: 'mg-lobby-stories' },
          storyCard('Default story', 'the one the server starts with', begin(), isLoading))),
      canChoose && played.length > 0
        ? section('mg-lobby-played', ['Last played'],
          h('ul', { class: 'mg-lobby-stories' },
            ...played.map((story) => storyCard(story.name || fileName(story.path), story.path, begin(story.path), isLoading))))
        : null,
      canChoose
        ? section('mg-lobby-all', [closedStories ? 'Stories ' : 'All stories ', h('span', { class: 'mg-lobby-storyCount' }, String(stories.length))],
          stories.length > 0
            ? h('ul', { class: 'mg-lobby-stories' },
              ...stories.map((story) => storyCard(story.name || fileName(story.path), story.path, begin(story.path), isLoading)))
            : h('p', { class: 'mg-lobby-noStories' }, closedStories ? 'This server lists none of the stories offered here.' : 'This server lists no stories.'))
        : null,
    );
  });
  return root;
}
