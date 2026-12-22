/**
 * The hotkeys of a story's choices (`<choice hotkey="…">`, the server's MAGIDML-TAG-REFERENCE.md, "Hotkeys"): read from
 * a command's `command-hotkeys` and matched against key events. A copy of magid-client-rct's
 * `magid-app/src/lib/hotkeys.ts`: change it there and copy it here.
 *
 * The server offers every key and leaves the choice to the client. This client keeps for itself Esc (skip, close) and
 * Alt+M / Alt+O (the menu, Options: magid-ui-kit.md §14); every other hotkey of a choice on screen wins over the
 * client's own letters.
 */

import type { ParsedElement } from '@magiden/client-core';

/** One hotkey, as the server sends it: `key` (compared with `KeyboardEvent.key`) or `code` (with `.code`). */
export interface Hotkey {
  key?: string;
  code?: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  /** For a reader: `Ctrl+Shift+A`, `Num 7`. */
  label: string;
  /** For `aria-keyshortcuts`: `Control+Shift+A`. */
  aria: string;
  capsLock?: LockState;
  numLock?: LockState;
  scrollLock?: LockState;
}

type LockState = 'on' | 'off';

export const HOTKEYS_FIELD = 'command-hotkeys';

const LOCKS = [['capsLock', 'CapsLock'], ['numLock', 'NumLock'], ['scrollLock', 'ScrollLock']] as const;

const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/** The hotkeys of a command response; entries the client can't read are left out. */
export function hotkeysOf(data: object): Hotkey[] {
  const raw = (data as Record<string, unknown>)[HOTKEYS_FIELD];
  return Array.isArray(raw) ? raw.filter(isHotkey) : [];
}

function isHotkey(value: unknown): value is Hotkey {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const named = typeof v.key === 'string' || typeof v.code === 'string';
  return named && typeof v.ctrl === 'boolean' && typeof v.alt === 'boolean' && typeof v.shift === 'boolean';
}

/** Whether the event is the hotkey: the key, the modifiers exactly, and the lock states it requires. */
export function matchesHotkey(e: KeyboardEvent, hotkey: Hotkey): boolean {
  if (e.metaKey) return false;
  let ctrl = e.ctrlKey;
  let alt = e.altKey;
  if (hotkey.code !== undefined) {
    if (e.code !== hotkey.code) return false;
  } else {
    if (hotkey.key === undefined || !sameKey(e.key, hotkey.key)) return false;
    // AltGr (Ctrl+Alt on Windows) types characters: `@` typed with AltGr is `@`, not Ctrl+Alt+@
    if (e.key.length === 1 && e.getModifierState?.('AltGraph')) {
      ctrl = false;
      alt = false;
    }
  }
  if (ctrl !== hotkey.ctrl || alt !== hotkey.alt || e.shiftKey !== hotkey.shift) return false;
  for (const [field, state] of LOCKS) {
    const required = hotkey[field];
    if (required !== undefined && (e.getModifierState?.(state) ?? false) !== (required === 'on')) return false;
  }
  return true;
}

// a character is compared without case (Caps Lock gives `W` for `w`); a named key exactly
function sameKey(eventKey: string, key: string): boolean {
  return key.length === 1 ? eventKey.toLowerCase() === key.toLowerCase() : eventKey === key;
}

/** Keys this client keeps whatever a story asks: Esc, Alt+M, Alt+O. */
export function reservedByClient(e: KeyboardEvent): boolean {
  if (e.key === 'Escape') return true;
  return e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'KeyM' || e.code === 'KeyO');
}

/**
 * Whether a key event may pick a choice at all: not handled yet, not held down, not while composing or typing in a
 * field, not inside a dialog, not one of the client's own keys.
 */
export function mayPickChoice(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.repeat || e.isComposing || reservedByClient(e)) return false;
  const target = e.composedPath()[0];
  const element = target instanceof Element ? target : null;
  return !element?.closest(EDITABLE) && !element?.closest('[role="dialog"]');
}

/** `aria-keyshortcuts` for the hotkeys: their `aria` values, separated by spaces; undefined for none. */
export function hotkeysAria(hotkeys: Hotkey[]): string | undefined {
  return hotkeys.length ? hotkeys.map((h) => h.aria).join(' ') : undefined;
}

/** A tooltip naming the hotkeys (`Key: W or ArrowUp`); undefined for none. */
export function hotkeysTitle(hotkeys: Hotkey[]): string | undefined {
  return hotkeys.length ? `Key: ${hotkeys.map((h) => h.label).join(' or ')}` : undefined;
}

/** The notice a player gets the first time a story shows a scene with hotkeys. */
export const HOTKEYS_NOTICE = 'This story uses the keyboard: point at a choice to see its key.';

/** Whether a scene's elements hold a choice with hotkeys: in a menu, or a command of its own; batches looked into. */
export function sceneHasHotkeys(elements: ParsedElement[]): boolean {
  return elements.some((element) => {
    if (element.type === 'responses') return sceneHasHotkeys(element.elements);
    if (element.type === 'command') return hotkeysOf(element.data).length > 0;
    return element.type === 'menu' && (element.data['menu-options'] ?? []).some((o) => hotkeysOf(o).length > 0);
  });
}
