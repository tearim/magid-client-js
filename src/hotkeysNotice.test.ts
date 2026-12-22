import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createMagidInstance, type MagidInstance } from './instance';
import { resolveMountOptions } from './options';
import { PREF_KEYS } from './prefs';
import { HOTKEYS_NOTICE } from './hotkeys';

// The notice that a story uses the keyboard: once, at the first scene with hotkeys of each story the player begins.
// magid-client-rct's store/hotkeysNotice.test.ts, against this client's instance.

const W = { key: 'w', ctrl: false, alt: false, shift: false, label: 'W', aria: 'W' };

let sessionId = 'sess-1';
let withHotkeys = true;

function scene() {
  const option: Record<string, unknown> = { 'command-name': 'go', 'command-description': 'Go' };
  if (withHotkeys) option['command-hotkeys'] = [W];
  return {
    responses: [
      { 'session-id': sessionId, 'file-request-token': 'tok-1', 'server-name': 'Magid' },
      { menu: 'hall', 'menu-description': 'A hall.', 'menu-options': [option] },
    ],
  };
}

function instance(isPhone = false): MagidInstance {
  const root = document.createElement('div');
  return createMagidInstance(resolveMountOptions({ mode: 'embedded', baseUrl: 'http://stories.test' }), {
    root,
    keyTarget: root,
    fullscreenTarget: null,
    setWindowSize: () => {},
    overlayTarget: root,
    isPhone: () => isPhone,
    stylesheets: { container: document.head, scope: null },
  });
}

const notices = (magid: MagidInstance) => magid.store.get().toasts.filter((t) => t.message === HOTKEYS_NOTICE);

describe('the hotkeys notice', () => {
  let magid: MagidInstance;

  beforeEach(() => {
    localStorage.clear();
    sessionId = 'sess-1';
    withHotkeys = true;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(scene()), { status: 200 })));
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    magid?.dispose();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is shown with the first scene that has hotkeys', async () => {
    magid = instance();
    await magid.client.send('');
    expect(notices(magid)).toHaveLength(1);
  });

  it('is not shown again for the next scene of the same story', async () => {
    magid = instance();
    await magid.client.send('');
    await magid.client.send('go');
    expect(notices(magid)).toHaveLength(1);
  });

  it('is not shown for a scene without hotkeys', async () => {
    withHotkeys = false;
    magid = instance();
    await magid.client.send('');
    expect(notices(magid)).toHaveLength(0);
  });

  it('is shown once hotkeys appear in a later scene', async () => {
    withHotkeys = false;
    magid = instance();
    await magid.client.send('');
    withHotkeys = true;
    await magid.client.send('go');
    expect(notices(magid)).toHaveLength(1);
  });

  it('is shown again for another story the player chose', async () => {
    magid = instance();
    await magid.client.send('');
    magid.prefs.set(PREF_KEYS.STORY_XML, 'other.xml');
    await magid.client.send('go');
    expect(notices(magid)).toHaveLength(2);
  });

  it('is shown again in a new session', async () => {
    magid = instance();
    await magid.client.send('');
    sessionId = 'sess-2';
    await magid.client.send('go');
    expect(notices(magid)).toHaveLength(2);
  });

  it('is not shown with the story hotkeys switched off', async () => {
    magid = instance();
    magid.prefs.set(PREF_KEYS.STORY_HOTKEYS, 'false');
    await magid.client.send('');
    expect(notices(magid)).toHaveLength(0);
  });

  it('is not shown with the keyboard shortcuts switched off', async () => {
    magid = instance();
    magid.prefs.set(PREF_KEYS.SHORTCUTS, 'false');
    await magid.client.send('');
    expect(notices(magid)).toHaveLength(0);
  });

  it('is not shown on a phone', async () => {
    magid = instance(true);
    await magid.client.send('');
    expect(notices(magid)).toHaveLength(0);
  });
});
