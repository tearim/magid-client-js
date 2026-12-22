import { describe, it, expect } from 'vitest';
import type { ParsedElement } from '@magiden/client-core';
import { hotkeysAria, hotkeysOf, hotkeysTitle, matchesHotkey, mayPickChoice, reservedByClient, sceneHasHotkeys, type Hotkey } from './hotkeys';

function hotkey(fields: Partial<Hotkey>): Hotkey {
  return { ctrl: false, alt: false, shift: false, label: 'X', aria: 'X', ...fields };
}

function key(init: KeyboardEventInit & Record<string, unknown>): KeyboardEvent {
  return new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
}

describe('hotkeysOf', () => {
  it('reads the command-hotkeys array', () => {
    const w = hotkey({ key: 'w' });
    expect(hotkeysOf({ 'command-hotkeys': [w] })).toEqual([w]);
  });

  it('gives none without command-hotkeys', () => {
    expect(hotkeysOf({ 'command-name': 'go' })).toEqual([]);
  });

  it('gives none when command-hotkeys is no array', () => {
    expect(hotkeysOf({ 'command-hotkeys': 'w' })).toEqual([]);
  });

  it('leaves out an entry with neither key nor code', () => {
    expect(hotkeysOf({ 'command-hotkeys': [{ ctrl: false, alt: false, shift: false }] })).toEqual([]);
  });

  it('leaves out an entry without its modifiers', () => {
    expect(hotkeysOf({ 'command-hotkeys': [{ key: 'w' }] })).toEqual([]);
  });
});

describe('matchesHotkey: by key', () => {
  it('matches the character', () => {
    expect(matchesHotkey(key({ key: 'w', code: 'KeyW' }), hotkey({ key: 'w' }))).toBe(true);
  });

  it('matches a letter without case (Caps Lock)', () => {
    expect(matchesHotkey(key({ key: 'W', code: 'KeyW' }), hotkey({ key: 'w' }))).toBe(true);
  });

  it('matches the character wherever the layout puts it', () => {
    expect(matchesHotkey(key({ key: 'w', code: 'KeyZ' }), hotkey({ key: 'w' }))).toBe(true);
  });

  it('matches - on the number pad', () => {
    expect(matchesHotkey(key({ key: '-', code: 'NumpadSubtract' }), hotkey({ key: '-' }))).toBe(true);
  });

  it('matches Enter on the number pad', () => {
    expect(matchesHotkey(key({ key: 'Enter', code: 'NumpadEnter' }), hotkey({ key: 'Enter' }))).toBe(true);
  });

  it('does not match another character', () => {
    expect(matchesHotkey(key({ key: 's', code: 'KeyS' }), hotkey({ key: 'w' }))).toBe(false);
  });

  it('compares a named key exactly', () => {
    expect(matchesHotkey(key({ key: 'arrowup', code: 'ArrowUp' }), hotkey({ key: 'ArrowUp' }))).toBe(false);
  });
});

describe('matchesHotkey: by code', () => {
  it('matches the physical key', () => {
    expect(matchesHotkey(key({ key: 'z', code: 'KeyW' }), hotkey({ code: 'KeyW' }))).toBe(true);
  });

  it('does not match the character on another key', () => {
    expect(matchesHotkey(key({ key: 'w', code: 'KeyZ' }), hotkey({ code: 'KeyW' }))).toBe(false);
  });

  it('NumpadSubtract does not match the main minus key', () => {
    expect(matchesHotkey(key({ key: '-', code: 'Minus' }), hotkey({ code: 'NumpadSubtract' }))).toBe(false);
  });
});

describe('matchesHotkey: modifiers', () => {
  it('requires shift when the hotkey has it', () => {
    expect(matchesHotkey(key({ key: 'A', code: 'KeyA' }), hotkey({ key: 'a', shift: true }))).toBe(false);
    expect(matchesHotkey(key({ key: 'A', code: 'KeyA', shiftKey: true }), hotkey({ key: 'a', shift: true }))).toBe(true);
  });

  it('refuses shift when the hotkey has none', () => {
    expect(matchesHotkey(key({ key: 'W', code: 'KeyW', shiftKey: true }), hotkey({ key: 'w' }))).toBe(false);
  });

  it('matches shift+! as the browser reports it', () => {
    expect(matchesHotkey(key({ key: '!', code: 'Digit1', shiftKey: true }), hotkey({ key: '!', shift: true }))).toBe(true);
  });

  it('requires ctrl when the hotkey has it', () => {
    expect(matchesHotkey(key({ key: 'w', code: 'KeyW', ctrlKey: true }), hotkey({ key: 'w', ctrl: true }))).toBe(true);
    expect(matchesHotkey(key({ key: 'w', code: 'KeyW' }), hotkey({ key: 'w', ctrl: true }))).toBe(false);
  });

  it('refuses ctrl when the hotkey has none', () => {
    expect(matchesHotkey(key({ key: 'w', code: 'KeyW', ctrlKey: true }), hotkey({ key: 'w' }))).toBe(false);
  });

  it('requires alt when the hotkey has it', () => {
    expect(matchesHotkey(key({ key: 'ArrowDown', code: 'ArrowDown', altKey: true }), hotkey({ key: 'ArrowDown', alt: true }))).toBe(true);
  });

  it('never matches with meta held', () => {
    expect(matchesHotkey(key({ key: 'w', code: 'KeyW', metaKey: true }), hotkey({ key: 'w' }))).toBe(false);
  });

  it('a character typed with AltGr is the character', () => {
    const e = key({ key: '@', code: 'KeyQ', ctrlKey: true, altKey: true, modifierAltGraph: true });
    expect(matchesHotkey(e, hotkey({ key: '@' }))).toBe(true);
  });

  it('Ctrl+Alt without AltGr is not the bare character', () => {
    const e = key({ key: '@', code: 'KeyQ', ctrlKey: true, altKey: true });
    expect(matchesHotkey(e, hotkey({ key: '@' }))).toBe(false);
  });
});

describe('matchesHotkey: lock states', () => {
  it('requires Num Lock off when asked', () => {
    const h = hotkey({ code: 'Numpad8', numLock: 'off' });
    expect(matchesHotkey(key({ key: 'ArrowUp', code: 'Numpad8' }), h)).toBe(true);
    expect(matchesHotkey(key({ key: '8', code: 'Numpad8', modifierNumLock: true }), h)).toBe(false);
  });

  it('requires Caps Lock on when asked', () => {
    const h = hotkey({ key: 'a', capsLock: 'on' });
    expect(matchesHotkey(key({ key: 'A', code: 'KeyA', modifierCapsLock: true }), h)).toBe(true);
    expect(matchesHotkey(key({ key: 'a', code: 'KeyA' }), h)).toBe(false);
  });

  it('ignores a lock the hotkey does not name', () => {
    expect(matchesHotkey(key({ key: 'a', code: 'KeyA', modifierScrollLock: true }), hotkey({ key: 'a' }))).toBe(true);
  });
});

describe('reservedByClient', () => {
  it('keeps Esc', () => {
    expect(reservedByClient(key({ key: 'Escape', code: 'Escape' }))).toBe(true);
  });

  it('keeps Alt+M and Alt+O', () => {
    expect(reservedByClient(key({ key: 'm', code: 'KeyM', altKey: true }))).toBe(true);
    expect(reservedByClient(key({ key: 'o', code: 'KeyO', altKey: true }))).toBe(true);
  });

  it('leaves plain M and O to the story', () => {
    expect(reservedByClient(key({ key: 'm', code: 'KeyM' }))).toBe(false);
    expect(reservedByClient(key({ key: 'o', code: 'KeyO' }))).toBe(false);
  });
});

describe('mayPickChoice', () => {
  function dispatchOn(target: EventTarget, e: KeyboardEvent): boolean {
    let result = false;
    target.addEventListener('keydown', (event) => { result = mayPickChoice(event as KeyboardEvent); }, { once: true });
    target.dispatchEvent(e);
    return result;
  }

  it('allows a key on the page', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);
    expect(dispatchOn(div, key({ key: 'w' }))).toBe(true);
    div.remove();
  });

  it('refuses a key typed into a field', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    expect(dispatchOn(input, key({ key: 'w' }))).toBe(false);
    input.remove();
  });

  it('refuses a key typed into a textarea', () => {
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    expect(dispatchOn(textarea, key({ key: 'w' }))).toBe(false);
    textarea.remove();
  });

  it('refuses a key typed into an editable element', () => {
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    const span = document.createElement('span');
    div.appendChild(span);
    document.body.appendChild(div);
    expect(dispatchOn(span, key({ key: 'w' }))).toBe(false);
    div.remove();
  });

  it('allows a key on an element whose contenteditable is false', () => {
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'false');
    document.body.appendChild(div);
    expect(dispatchOn(div, key({ key: 'w' }))).toBe(true);
    div.remove();
  });

  it('refuses a key typed into a field inside a shadow root, heard outside it', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const input = document.createElement('input');
    host.attachShadow({ mode: 'open' }).appendChild(input);
    let result = true;
    host.addEventListener('keydown', (event) => { result = mayPickChoice(event as KeyboardEvent); }, { once: true });
    input.dispatchEvent(key({ key: 'w', composed: true }));
    expect(result).toBe(false);
    host.remove();
  });

  it('refuses a key inside a dialog', () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const button = document.createElement('button');
    dialog.appendChild(button);
    document.body.appendChild(dialog);
    expect(dispatchOn(button, key({ key: 'w' }))).toBe(false);
    dialog.remove();
  });

  it('refuses a held key', () => {
    expect(dispatchOn(document.body, key({ key: 'w', repeat: true }))).toBe(false);
  });

  it('refuses a handled key', () => {
    const e = key({ key: 'w' });
    e.preventDefault();
    expect(dispatchOn(document.body, e)).toBe(false);
  });

  it("refuses the client's Esc", () => {
    expect(dispatchOn(document.body, key({ key: 'Escape' }))).toBe(false);
  });
});

describe('sceneHasHotkeys', () => {
  const withHotkey = { 'command-name': 'go', 'command-description': 'Go', 'command-hotkeys': [hotkey({ key: 'w' })] };
  const plain = { 'command-name': 'go', 'command-description': 'Go' };
  const menu = (...options: object[]) => ({ type: 'menu', data: { 'menu-options': options } }) as ParsedElement;

  it('finds a menu option with hotkeys', () => {
    expect(sceneHasHotkeys([menu(plain, withHotkey)])).toBe(true);
  });

  it('finds a command of its own with hotkeys', () => {
    expect(sceneHasHotkeys([{ type: 'command', data: withHotkey } as ParsedElement])).toBe(true);
  });

  it('finds a menu inside a batch of responses', () => {
    expect(sceneHasHotkeys([{ type: 'responses', elements: [menu(withHotkey)] } as ParsedElement])).toBe(true);
  });

  it('finds none in a menu without hotkeys', () => {
    expect(sceneHasHotkeys([menu(plain)])).toBe(false);
  });

  it('finds none in a narration', () => {
    expect(sceneHasHotkeys([{ type: 'narration', data: { text: 'w' } } as ParsedElement])).toBe(false);
  });
});

describe('labels', () => {
  const w = hotkey({ key: 'w', label: 'W', aria: 'W' });
  const up = hotkey({ key: 'ArrowUp', label: 'ArrowUp', aria: 'ArrowUp' });

  it('aria-keyshortcuts lists the aria values, separated by spaces', () => {
    expect(hotkeysAria([w, up])).toBe('W ArrowUp');
  });

  it('the title names the labels', () => {
    expect(hotkeysTitle([w, up])).toBe('Key: W or ArrowUp');
  });

  it('no hotkeys, no attributes', () => {
    expect(hotkeysAria([])).toBeUndefined();
    expect(hotkeysTitle([])).toBeUndefined();
  });
});
