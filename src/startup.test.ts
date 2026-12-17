import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@magiden/client-core';
import { mountMagid, type MagidHandle } from './mount';
import { PREF_KEYS } from './prefs';
import type { MagidMountOptions } from './options';

const SERVER = 'http://stories.test';
const OASIS = 'oasis/oasis.xml';
const HOLA = 'hola/hola.xml';
const ALL = ['start-session', 'play', 'choose-story', 'restart'];

// A server as the real one answers: a new session's first answer announces the session and holds no scene; '' then
// fetches the scene of the session's story, which set-xml changes. `sessions` holds the story of each session.
function magidServer(categories: string[] = ALL, stories: string[] = [OASIS, HOLA]) {
  const commands: string[] = [];
  const sessions = new Map<string, string>();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const { searchParams } = new URL(url);
    const cmd = searchParams.get('cmd') ?? '';
    const id = (init?.headers as Record<string, string> | undefined)?.['Magid-Session'] ?? '';
    commands.push(cmd === 'set-xml' ? `set-xml ${searchParams.get('path')}` : cmd);
    const json = (body: object) => new Response(JSON.stringify(body), { status: 200 });
    if (!sessions.has(id)) {
      const fresh = `sess-${sessions.size + 1}`;
      sessions.set(fresh, 'default');
      return json({
        'session-id': fresh, 'file-request-token': 'tok', 'server-name': 'Magid', 'access-level': 'user',
        'allowed-categories': categories, 'available-xmls': stories.map((path) => ({ path, name: path })),
      });
    }
    if (cmd === 'list-xmls') return json(stories.map((path) => ({ path, name: path })));
    if (cmd === 'set-xml') {
      sessions.set(id, searchParams.get('path')!);
      return json({ status: 'The server was reloaded.', 'allowed-categories': categories, 'access-level': 'user' });
    }
    return json({ menu: 'first', 'menu-description': `Scene of ${sessions.get(id)}`, 'menu-options': [] });
  }));
  return { commands, sessions };
}

describe('starting the app', () => {
  let element: HTMLElement;
  let handle: MagidHandle | undefined;

  const mountApp = async (options: MagidMountOptions = {}) => {
    handle = mountMagid(element, { mode: 'app', baseUrl: SERVER, ...options });
    await new Promise((r) => setTimeout(r, 20));
  };
  const unmount = () => { handle?.unmount(); handle = undefined; };
  const resumes = (sessions: Map<string, string>, story: string) => {
    sessions.set('kept', story);
    localStorage.setItem(STORAGE_KEYS.SESSION_ID, 'kept');
    localStorage.setItem(STORAGE_KEYS.STORY_PATH, story);
  };

  beforeEach(() => {
    localStorage.clear();
    element = document.createElement('section');
    document.body.appendChild(element);
  });

  afterEach(() => {
    unmount();
    element.remove();
    vi.unstubAllGlobals();
  });

  it('opens a new session on the lobby where the player may choose a story', async () => {
    magidServer();
    await mountApp();

    expect(element.textContent).toContain('All stories');
    expect(element.textContent).not.toContain('Scene of');
  });

  it('goes straight into the story where the server lets the player choose none', async () => {
    magidServer(['start-session', 'play'], [OASIS]);
    await mountApp();

    expect(element.textContent).toContain('Scene of default');
  });

  it('shows the server’s first scene when the default story is begun from the lobby', async () => {
    magidServer();
    await mountApp();
    (element.querySelector('button[aria-label="Begin Default story"]') as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 20));

    expect(element.textContent).toContain('Scene of default');
  });

  it('shows the first scene of a new session in the story-only client', async () => {
    magidServer();
    await mountApp({ chrome: 'story' });

    expect(element.textContent).toContain('Scene of default');
  });

  it('starts a story-only client with closed stories on the first of them', async () => {
    magidServer();
    await mountApp({ chrome: 'story', stories: [HOLA] });

    expect(element.textContent).toContain(`Scene of ${HOLA}`);
  });

  it('starts on the default server while the player has none saved', async () => {
    magidServer();
    await mountApp({ baseUrl: undefined, defaultServer: 'http://packaged.test/magid' });

    const asked = (fetch as unknown as { mock: { calls: [string][] } }).mock.calls[0][0];
    expect(asked).toContain('http://packaged.test/magid');
  });

  it('keeps the player’s saved server before the default one', async () => {
    localStorage.setItem(PREF_KEYS.SERVER_ADDRESS, 'http://saved.test');
    magidServer();
    await mountApp({ baseUrl: undefined, defaultServer: 'http://packaged.test/magid' });

    const asked = (fetch as unknown as { mock: { calls: [string][] } }).mock.calls[0][0];
    expect(asked).toContain('http://saved.test');
  });

  describe('the link’s story', () => {
    it('starts at once, without the lobby', async () => {
      const { commands } = magidServer();
      await mountApp({ linkStory: HOLA });

      expect(element.textContent).toContain(`Scene of ${HOLA}`);
      expect(element.querySelector('header')).not.toBeNull();
      expect(commands).toEqual(['', `set-xml ${HOLA}`, '']);
    });

    it('starts in a story-only client', async () => {
      magidServer();
      await mountApp({ linkStory: HOLA, chrome: 'story' });

      expect(element.textContent).toContain(`Scene of ${HOLA}`);
      expect(element.querySelector('header')).toBeNull();
    });

    it('goes on where the player was when the session already plays it', async () => {
      const { commands, sessions } = magidServer();
      resumes(sessions, HOLA);
      await mountApp({ linkStory: HOLA });

      expect(element.textContent).toContain(`Scene of ${HOLA}`);
      expect(commands).toEqual(['']);
    });

    it('replaces another story of a stored session', async () => {
      const { sessions } = magidServer();
      resumes(sessions, OASIS);
      await mountApp({ linkStory: HOLA });

      expect(element.textContent).toContain(`Scene of ${HOLA}`);
    });

    it('leaves the story the player went on to when the page is reloaded', async () => {
      const { sessions } = magidServer();
      resumes(sessions, OASIS);
      await mountApp({ linkStory: HOLA, reloaded: true });

      expect(element.textContent).toContain(`Scene of ${OASIS}`);
    });

    it('starts after the player ended an earlier session', async () => {
      localStorage.setItem(PREF_KEYS.SESSION_ENDED, 'true');
      magidServer();
      await mountApp({ linkStory: HOLA });

      expect(element.textContent).toContain(`Scene of ${HOLA}`);
    });

    it('leaves an ended session ended when the page is reloaded', async () => {
      localStorage.setItem(PREF_KEYS.SESSION_ENDED, 'true');
      const { commands } = magidServer();
      await mountApp({ linkStory: HOLA, reloaded: true });

      expect(commands).toEqual([]);
    });

    it('is refused outside the client’s closed stories, with a notice and the lobby', async () => {
      const { commands } = magidServer();
      await mountApp({ linkStory: HOLA, stories: [OASIS] });

      expect(commands).not.toContain(`set-xml ${HOLA}`);
      expect(element.textContent).toContain('not offered here');
      expect(element.querySelector(`button[aria-label="Begin ${OASIS}"]`)).not.toBeNull();
    });

    it('is refused when the server doesn’t list it, and the scene on screen stays', async () => {
      const { commands, sessions } = magidServer();
      resumes(sessions, OASIS);
      await mountApp({ linkStory: 'nope/nope.xml' });

      expect(commands).not.toContain('set-xml nope/nope.xml');
      expect(element.textContent).toContain('not offered here');
      expect(element.textContent).toContain(`Scene of ${OASIS}`);
    });

    it('gives way to the story of a story-bound server, with a notice', async () => {
      magidServer(['start-session', 'play'], [OASIS]);
      await mountApp({ linkStory: HOLA });

      expect(element.textContent).toContain('Scene of default');
      expect(element.textContent).toContain('not offered here');
    });

    it('is no reason for a notice when it is the story-bound server’s own', async () => {
      magidServer(['start-session', 'play'], [OASIS]);
      await mountApp({ linkStory: OASIS });

      expect(element.textContent).toContain('Scene of default');
      expect(element.textContent).not.toContain('not offered here');
    });
  });
});
