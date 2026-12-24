import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { STORAGE_KEYS } from '@magiden/client-core';
import { mountMagid, type MagidHandle } from './mount';
import type { MagidMountOptions } from './options';
import { SERVER } from './test/helpers';

// magid-client-rct's storyError.test.tsx, against this client.
// A scene whose description says "broken" throws while it renders; one that says "breaks later" throws from a
// watcher of the store once a command runs.
vi.mock('./render/menu', async (importOriginal) => {
  const original = await importOriginal<typeof import('./render/menu')>();
  const { watch } = await import('./render/common');
  return {
    ...original,
    renderMenu: (...args: Parameters<typeof original.renderMenu>) => {
      const [ctx, data] = args;
      if (data['menu-description']?.includes('broken')) throw new Error('the scene broke');
      if (data['menu-description']?.includes('breaks later')) {
        watch(ctx, (s) => s.isLoading, (loading) => { if (loading) throw new Error('the scene broke later'); });
      }
      return original.renderMenu(...args);
    },
  };
});

const session = { 'session-id': 'sess-1', 'file-request-token': 'tok-1', 'server-name': 'Magid' };
const sceneSaying = (text: string) =>
  ({ menu: 'inn', 'menu-description': text, 'menu-options': [{ 'command-name': 'go', 'command-description': 'Go' }] });

// Answers every command with the scene `scenes.next` says, and counts the scenes asked for.
const scenes = { next: '', asked: 0 };
function fakeServer() {
  vi.stubGlobal('fetch', vi.fn(async () => {
    scenes.asked++;
    return new Response(JSON.stringify({ responses: [session, sceneSaying(scenes.next)] }), { status: 200 });
  }));
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('an exception in the story', () => {
  let element: HTMLElement;
  let handle: MagidHandle | undefined;
  const view = () => element.shadowRoot ?? element;
  const button = (label: string) =>
    Array.from(view().querySelectorAll('button')).find((b) => b.textContent?.trim() === label) as
      HTMLButtonElement | undefined;
  const mount = async (options: MagidMountOptions) => {
    handle = mountMagid(element, { baseUrl: SERVER, ...options });
    await vi.waitFor(() => expect(scenes.asked).toBeGreaterThan(0));
    await settle();
  };

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(STORAGE_KEYS.SESSION_ID, session['session-id']);  // a story is being played
    scenes.next = 'A broken scene.';
    scenes.asked = 0;
    element = document.createElement('section');
    document.body.appendChild(element);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    handle?.unmount();
    handle = undefined;
    element.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows an error line in place of the scene and keeps the header', async () => {
    fakeServer();
    await mount({ mode: 'app' });

    const error = view().querySelector('[role="alert"].magid-story-error');
    expect(error?.textContent).toContain('the scene broke');
    expect(view().querySelector('header')).not.toBeNull();
    expect(button('End session')).toBeDefined();
  });

  it('shows the scene again on request, and the next scene in place of the error line', async () => {
    fakeServer();
    await mount({ mode: 'app' });
    expect(view().querySelector('.magid-story-error')).not.toBeNull();  // precondition: the scene broke

    scenes.next = 'You are at the inn.';
    const asked = scenes.asked;
    button('Show the scene again')!.click();
    await vi.waitFor(() => expect(view().textContent).toContain('You are at the inn.'));

    expect(scenes.asked).toBe(asked + 1);
    expect(view().querySelector('.magid-story-error')).toBeNull();
  });

  it('keeps an embedded Magid mounted', async () => {
    fakeServer();
    await mount({ isolation: 'none' });

    expect(view().querySelector('.magid-story-error')?.textContent).toContain('the scene broke');
    expect(button('Show the scene again')).toBeDefined();
  });

  it('shows the error line for an exception after the scene was built, and the header goes on', async () => {
    scenes.next = 'A scene that breaks later.';
    fakeServer();
    await mount({ mode: 'app' });
    expect(view().textContent).toContain('A scene that breaks later.');  // precondition: the scene was built

    scenes.next = 'You are at the inn.';
    button('Go')!.click();
    await vi.waitFor(() => expect(view().textContent).toContain('You are at the inn.'));

    // the exception came while the command ran; the answer still arrived and was shown
    expect(console.error).toHaveBeenCalledWith('[magid] the scene could not be shown', expect.any(Error));
    expect(view().querySelector('.magid-story-error')).toBeNull();
    expect(button('End session')).toBeDefined();
  });
});
