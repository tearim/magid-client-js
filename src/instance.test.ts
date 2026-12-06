import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fakeServer, SERVER, testCtx } from './test/helpers';

const session = { 'session-id': 'sess-1', 'file-request-token': 'tok-1', 'server-name': 'Magid' };
const menu = { menu: 'inn', 'menu-description': 'You are at the inn.', 'menu-options': [] };
const batch = { responses: [session, menu] };

describe('instance: selectStory', () => {
  let ctx: ReturnType<typeof testCtx>;

  beforeEach(() => localStorage.clear());
  afterEach(() => { ctx.dispose(); vi.unstubAllGlobals(); });

  it('without a session, opens one before arming the story', async () => {
    const server = fakeServer(batch);
    ctx = testCtx({ baseUrl: SERVER });

    const ok = await ctx.magid.selectStory('oasis/oasis.xml');

    expect(ok).toBe(true);
    expect(server.commands()).toEqual(['', 'set-xml']);
  });

  it('with a session, arms the story at once', async () => {
    const server = fakeServer(batch);
    ctx = testCtx({ baseUrl: SERVER });
    await ctx.magid.client.send('');

    await ctx.magid.selectStory('oasis/oasis.xml');

    expect(server.commands()).toEqual(['', 'set-xml']);
  });

  it('remembers the armed story with its server', async () => {
    fakeServer(batch);
    ctx = testCtx({ baseUrl: SERVER });
    ctx.magid.urlHistory.add(SERVER);

    await ctx.magid.selectStory('oasis/oasis.xml');

    expect(ctx.magid.urlHistory.entries()[0].stories).toEqual([{ path: 'oasis/oasis.xml' }]);
  });
});
