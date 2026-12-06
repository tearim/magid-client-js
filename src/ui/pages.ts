import { h, replaceChildren } from '../dom/h';
import { watchAll, type Ctx } from '../render/common';
import { magidLogo } from './logo';

// The welcome page (no server session yet) and the server lobby (a session, no story scene yet), on the UI kit as
// magid-client-rct's WelcomePage and ServerLobbyPage.

export function renderWelcomePage(ctx: Ctx, onConnect: () => void, onOptions: () => void, connectDisabled: boolean): HTMLElement {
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
