import { h } from '../dom/h';
import { PREF_KEYS } from '../prefs';
import type { Ctx } from '../render/common';

const HINT_MS = 8000;

export type MenuStatus = 'online' | 'offline' | 'error';

function cornerIcon(expanded: boolean): HTMLElement {
  return h('span', { class: `mg-corner mg-corner--${expanded ? 'in' : 'out'}`, attrs: { 'aria-hidden': 'true' } },
    h('span', { class: 'mg-corner__box' }), h('span', { class: 'mg-corner__line' }));
}

/**
 * The menu toggle (magid-ui-kit.md §13), as magid-client-rct's MenuToggle: at the header's right edge, and alone over
 * the story in reading mode, with the status as a dot on it. `show` brings it up to date; the caller places it.
 */
export function menuToggle(controls: string, onToggle: () => void) {
  const element = h('button', { type: 'button', attrs: { 'aria-controls': controls }, on: { click: onToggle } });
  return {
    element,
    show(expanded: boolean, status: MenuStatus, shortcuts: boolean): void {
      const label = expanded ? 'Hide menu' : 'Show menu';
      element.className = `mg-btn mg-ghost mg-btn--icon mg-btn--neutral mg-menu-toggle${expanded ? '' : ' mg-menu-toggle--floating mg-chrome'}`;
      element.dataset.state = status;
      element.title = shortcuts ? `${label} (M)` : label;
      const attrs: Record<string, string | null> = {
        'aria-expanded': String(expanded), 'aria-label': label,
        'aria-description': !expanded && status !== 'online' ? `Status: ${status}` : null,
        'aria-keyshortcuts': shortcuts ? 'M Alt+M' : null,
      };
      for (const [name, value] of Object.entries(attrs)) {
        if (value === null) element.removeAttribute(name);
        else element.setAttribute(name, value);
      }
      element.replaceChildren(cornerIcon(expanded));
    },
  };
}

/** "Menu is here", beside the floating toggle, the first time reading mode is entered, and never again. */
export function menuHint(ctx: Ctx): void {
  const { prefs, host } = ctx.magid;
  if (prefs.getBoolean(PREF_KEYS.MENU_HINT_SHOWN)) return;
  prefs.setBoolean(PREF_KEYS.MENU_HINT_SHOWN, true);
  const hint = h('button', { type: 'button', class: 'mg-menu-hint mg-chrome', on: { click: () => hint.remove() } },
    h('span', { attrs: { role: 'status' } }, 'Menu is here'), ' ', h('span', { attrs: { 'aria-hidden': 'true' } }, '→'));
  host.root.appendChild(hint);
  ctx.scope.timeout(() => hint.remove(), HINT_MS);
  ctx.scope.add(() => hint.remove());
}
