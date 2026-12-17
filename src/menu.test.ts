import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@magiden/client-core';
import type { MagidInstance } from './instance';
import type { MagidMountOptions } from './options';
import { PREF_KEYS } from './prefs';
import { testCtx } from './test/helpers';
import { renderApp } from './ui/app';

const scene = { menu: 'inn', 'menu-description': 'You are at the inn.', 'menu-options': [] };

describe('the menu', () => {
  let magid: MagidInstance;
  let ctx: ReturnType<typeof testCtx>;
  let answer: () => object;

  const settle = () => new Promise((r) => setTimeout(r, 10));
  const mount = async (options: MagidMountOptions = {}) => {
    ctx = testCtx({ mode: 'app', baseUrl: 'http://stories.test', ...options });
    ({ magid } = ctx);
    ctx.root.appendChild(renderApp(ctx));
    await settle();
  };
  const q = (selector: string) => magid.host.root.querySelector<HTMLElement>(selector);
  const menu = () => q('header')?.dataset.menu;
  const toggle = () => q('.mg-menu-toggle')!;
  const key = (code: string, init: KeyboardEventInit = {}, target: HTMLElement = magid.host.root) => {
    const event = new KeyboardEvent('keydown', {
      code, key: code === 'Escape' ? 'Escape' : code.slice(3).toLowerCase(), bubbles: true, cancelable: true,
      composed: true, ...init,
    });
    target.dispatchEvent(event);
    return event;
  };
  const dialog = () => q('[role="dialog"]');

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(STORAGE_KEYS.SESSION_ID, 'sess-1');
    answer = () => scene;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(answer()), { status: 200 })));
  });

  afterEach(() => {
    ctx.dispose();
    vi.unstubAllGlobals();
  });

  describe('state', () => {
    it('starts expanded, the toggle last in the header and the status before it', async () => {
      await mount();

      expect(menu()).toBe('expanded');
      const parts = Array.from(q('header')!.children);
      expect(parts.at(-1)).toBe(toggle());
      expect(parts.at(-2)?.getAttribute('role')).toBe('status');
      expect([toggle().getAttribute('aria-expanded'), toggle().getAttribute('aria-label')]).toEqual(['true', 'Hide menu']);
    });

    it('collapses to the toggle alone, outside the header, and remembers it', async () => {
      await mount();
      toggle().click();

      expect(menu()).toBe('reading');
      expect(q('header')!.contains(toggle())).toBe(false);
      expect([toggle().getAttribute('aria-expanded'), toggle().getAttribute('aria-label')]).toEqual(['false', 'Show menu']);
      expect(localStorage.getItem(PREF_KEYS.MENU)).toBe('reading');
    });

    it('comes back as the player left it', async () => {
      localStorage.setItem(PREF_KEYS.MENU, 'reading');
      await mount();

      expect(menu()).toBe('reading');
    });

    it('keeps the focus on the toggle as it changes its place', async () => {
      await mount();
      toggle().focus();
      toggle().click();

      expect(document.activeElement).toBe(toggle());
    });

    it('shows the hint the first time only', async () => {
      await mount();
      expect(q('.mg-menu-hint')).toBeNull();
      toggle().click();
      expect(q('.mg-menu-hint')?.textContent).toContain('Menu is here');
      toggle().click();
      toggle().click();

      expect(q('.mg-menu-hint')).toBeNull();
    });

    it('starts in reading mode with menus "minimize", without storing it', async () => {
      await mount({ menus: 'minimize' });

      expect(menu()).toBe('reading');
      expect(localStorage.getItem(PREF_KEYS.MENU)).toBeNull();
    });

    it('can’t be collapsed with menus "always"', async () => {
      localStorage.setItem(PREF_KEYS.MENU, 'reading');
      await mount({ menus: 'always' });
      key('KeyM');
      key('Escape');

      expect(menu()).toBe('expanded');
      expect(q('.mg-menu-toggle')).toBeNull();
    });
  });

  describe('shortcuts', () => {
    it('M toggles the menu', async () => {
      await mount();
      key('KeyM');
      expect(menu()).toBe('reading');
      key('KeyM');
      expect(menu()).toBe('expanded');
    });

    it('O opens the Options from reading mode', async () => {
      localStorage.setItem(PREF_KEYS.MENU, 'reading');
      await mount();
      key('KeyO');

      expect(dialog()).not.toBeNull();
      expect(menu()).toBe('reading');
    });

    it('Esc closes the Options first, then collapses the menu', async () => {
      await mount();
      key('KeyO');
      key('Escape', {}, dialog()!);
      expect([dialog(), menu()]).toEqual([null, 'expanded']);
      key('Escape');

      expect(menu()).toBe('reading');
    });

    it('Esc skips a text being typed before it collapses the menu', async () => {
      answer = () => ({ responses: [{ narration: 'Once DCSTP_60000@ upon a time' }] });
      await mount();
      expect(magid.host.root.textContent).not.toContain('upon a time');  // precondition: still being typed
      key('Escape');
      await settle();
      expect(magid.host.root.textContent).toContain('upon a time');
      expect(menu()).toBe('expanded');
      key('Escape');

      expect(menu()).toBe('reading');
    });

    it.each(['input', 'textarea', 'select'])('letters do nothing while the focus is in a %s', async (tag) => {
      await mount();
      const field = q('main')!.appendChild(document.createElement(tag));
      const event = key('KeyM', {}, field);

      expect([menu(), event.defaultPrevented]).toEqual(['expanded', false]);
      field.remove();
    });

    it('letters do nothing in editable content', async () => {
      await mount();
      const field = q('main')!.appendChild(document.createElement('div'));
      field.setAttribute('contenteditable', 'true');
      key('KeyO', {}, field);

      expect(dialog()).toBeNull();
      field.remove();
    });

    it('only the Alt variants work while a story has claimed the keyboard', async () => {
      answer = () => ({ responses: [{ config: { 'story-keyboard': 'claimed' } }, scene] });
      await mount();
      key('KeyM');
      expect(menu()).toBe('expanded');
      key('KeyM', { altKey: true, key: 'µ' });
      expect(menu()).toBe('reading');
      key('KeyO', { altKey: true });

      expect(dialog()).not.toBeNull();
    });

    it('letters work where a story leaves the keyboard free', async () => {
      answer = () => ({ responses: [{ config: { 'story-keyboard': 'free' } }, scene] });
      await mount();
      key('KeyM');

      expect(menu()).toBe('reading');
    });

    it.each([{ ctrlKey: true }, { metaKey: true }, { ctrlKey: true, altKey: true }])('leaves %o to the browser', async (held) => {
      await mount();
      const events = [key('KeyM', held), key('KeyO', held)];

      expect(menu()).toBe('expanded');
      expect(dialog()).toBeNull();
      expect(events.some((e) => e.defaultPrevented)).toBe(false);
    });

    it('the Options switch them off', async () => {
      await mount();
      key('KeyO');
      const box = Array.from(dialog()!.querySelectorAll('label')).find((l) => l.textContent?.includes('Keyboard shortcuts'))!
        .querySelector('input')!;
      expect(box.checked).toBe(true);  // precondition: on by default
      box.click();
      Array.from(dialog()!.querySelectorAll('button')).find((b) => b.textContent === 'Save')!.click();
      key('KeyM');
      key('KeyM', { altKey: true });
      key('KeyO');

      expect([menu(), dialog()]).toEqual(['expanded', null]);
    });

    it('the story-only client has none', async () => {
      await mount({ chrome: 'story' });
      key('KeyO');
      key('KeyM');

      expect([dialog(), q('header')]).toEqual([null, null]);
    });
  });

  describe('problems in reading mode', () => {
    const showMenu = () => Array.from(magid.host.root.querySelectorAll('button')).find((b) => b.textContent === 'Show menu' && !b.hidden);

    it('names a lost connection and leads to the menu', async () => {
      localStorage.setItem(PREF_KEYS.MENU, 'reading');
      await mount();
      vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
      await magid.send('go');

      expect(magid.host.root.textContent).toContain('Connection lost');
      expect(toggle().dataset.state).toBe('offline');
      showMenu()!.click();

      expect(menu()).toBe('expanded');
      expect(showMenu()).toBeUndefined();
    });

    it('shows a server error as the server words it', async () => {
      localStorage.setItem(PREF_KEYS.MENU, 'reading');
      await mount();
      answer = () => ({ status: 'error', code: 'E00000', message: 'The lantern went out.' });
      await magid.send('go');

      expect(magid.host.root.textContent).toContain('The lantern went out.');
      expect(showMenu()).toBeDefined();
    });

    it('offers no menu that is already shown', async () => {
      await mount();
      magid.addProblem('The lantern went out.');

      expect(magid.host.root.textContent).toContain('The lantern went out.');
      expect(showMenu()).toBeUndefined();
    });
  });
});
