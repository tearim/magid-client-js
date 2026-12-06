import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PREF_KEYS } from './prefs';
import { fakeServer, SERVER, testCtx } from './test/helpers';

const session = { 'session-id': 'sess-1', 'file-request-token': 'tok-1', 'server-name': 'Magid' };
const menu = { menu: 'inn', 'menu-description': 'You are at the inn.', 'menu-options': [] };
const batch = { responses: [session, menu] };

describe('instance: stories and sessions', () => {
  let ctx: ReturnType<typeof testCtx>;

  beforeEach(() => localStorage.clear());
  afterEach(() => { ctx.dispose(); vi.unstubAllGlobals(); });

  it('selectStory arms the story in the current session', async () => {
    const server = fakeServer(batch);
    ctx = testCtx({ baseUrl: SERVER });
    await ctx.magid.client.send('');

    const ok = await ctx.magid.selectStory('oasis/oasis.xml');

    expect(ok).toBe(true);
    expect(server.commands()).toEqual(['', 'set-xml']);
  });

  it('selectStory opens no session of its own', async () => {
    const server = fakeServer(batch);
    ctx = testCtx({ baseUrl: SERVER });

    await ctx.magid.selectStory('oasis/oasis.xml');

    expect(server.commands()).toEqual(['set-xml']);
  });

  it('beginStory without a session opens one, arms the story and shows it', async () => {
    const server = fakeServer(batch);
    ctx = testCtx({ baseUrl: SERVER });

    const ok = await ctx.magid.beginStory('oasis/oasis.xml');

    expect(ok).toBe(true);
    expect(server.commands()).toEqual(['', 'set-xml', '']);
  });

  it('beginStory with no story leaves the lobby for the scene the session started with', async () => {
    const server = fakeServer(batch);
    ctx = testCtx({ baseUrl: SERVER });
    await ctx.magid.client.send('');
    ctx.magid.enterLobby();

    await ctx.magid.beginStory();

    expect(ctx.magid.store.get().lobby).toBe(false);
    expect(server.commands()).toEqual(['']);
  });

  it('remembers the armed story with its server', async () => {
    fakeServer(batch);
    ctx = testCtx({ baseUrl: SERVER });
    ctx.magid.urlHistory.add(SERVER);
    await ctx.magid.client.send('');

    await ctx.magid.selectStory('oasis/oasis.xml');

    expect(ctx.magid.urlHistory.entries()[0].stories).toEqual([{ path: 'oasis/oasis.xml' }]);
  });

  it('End session is remembered until a story is begun', async () => {
    fakeServer(batch);
    ctx = testCtx({ baseUrl: SERVER });
    await ctx.magid.client.send('');

    await ctx.magid.endSession();
    expect(ctx.magid.prefs.getBoolean(PREF_KEYS.SESSION_ENDED)).toBe(true);

    await ctx.magid.beginStory();
    expect(ctx.magid.prefs.getBoolean(PREF_KEYS.SESSION_ENDED)).toBe(false);
  });
});
