import { h } from '../dom/h';
import { PREF_KEYS } from '../prefs';
import type { Ctx } from '../render/common';

const HINT_MS = 8000;

export type MenuStatus = 'online' | 'offline' | 'error';

const NS = 'http://www.w3.org/2000/svg';
function glyph(expanded: boolean): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({
    width: '18', height: '18', viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6',
    'stroke-linecap': 'round', 'aria-hidden': 'true',
  })) svg.setAttribute(k, v);
  if (expanded) {
    const cross = document.createElementNS(NS, 'path');
    cross.setAttribute('d', 'M3.5 3.5l9 9M12.5 3.5l-9 9');
    svg.appendChild(cross);
  } else {
    for (const cx of ['3', '8', '13']) {
      const dot = document.createElementNS(NS, 'circle');
      for (const [k, v] of Object.entries({ cx, cy: '8', r: '1.5', fill: 'currentColor', stroke: 'none' })) dot.setAttribute(k, v);
      svg.appendChild(dot);
    }
  }
  return svg;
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
      element.replaceChildren(glyph(expanded));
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
