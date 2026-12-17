import { afterEach, describe, expect, it, vi } from 'vitest';
import { startApp } from './startApp';
import type { MagidHandle } from './mount';
import type { MagidMountOptions } from './options';

const BOUND = JSON.stringify({
  'client-servers-freedom': 'bound',
  'client-server': '/magid',
  'client-story-freedom': 'bound',
  'client-story': 'hola/hola.xml',
});

function answering(body: string, init: ResponseInit) {
  return vi.fn<typeof fetch>(async () => new Response(body, init));
}

function fakeMount() {
  return vi.fn<(element: HTMLElement, options: MagidMountOptions) => MagidHandle>(() => ({ unmount() {} }));
}

describe('startApp', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('mounts the story-only client a bound configuration describes', async () => {
    const root = document.createElement('div');
    const mount = fakeMount();

    await startApp(root, 'https://stories.example/', answering(BOUND, { status: 200 }), mount);

    expect(mount).toHaveBeenCalledWith(root, {
      mode: 'app', serverFreedom: 'bound', baseUrl: 'https://stories.example/magid', story: 'hola/hola.xml',
      storyBound: true, chrome: 'story',
    });
  });

  it('keeps a bound client on its server whatever the link names', async () => {
    const mount = fakeMount();

    await startApp(document.createElement('div'), 'https://stories.example/?magidServer=https://elsewhere.example',
      answering(BOUND, { status: 200 }), mount);

    expect(mount.mock.calls[0][1].baseUrl).toBe('https://stories.example/magid');
  });

  const CLOSED = JSON.stringify({
    'client-servers-freedom': 'closed',
    'client-servers': ['/magid', 'https://other.example/magid'],
  });

  it('lets a link pick a server of a closed pool', async () => {
    const mount = fakeMount();

    await startApp(document.createElement('div'), 'https://stories.example/?magidServer=https://other.example/magid/',
      answering(CLOSED, { status: 200 }), mount);

    expect(mount.mock.calls[0][1].baseUrl).toBe('https://other.example/magid');
  });

  it('ignores a link to a server outside a closed pool', async () => {
    const mount = fakeMount();

    await startApp(document.createElement('div'), 'https://stories.example/?magidServer=https://elsewhere.example',
      answering(CLOSED, { status: 200 }), mount);

    expect(mount.mock.calls[0][1].baseUrl).toBeUndefined();
    expect(mount.mock.calls[0][1].servers).toEqual(['https://stories.example/magid', 'https://other.example/magid']);
  });

  it('takes the link’s story and menus, which nothing in the configuration decides', async () => {
    const mount = fakeMount();

    await startApp(document.createElement('div'),
      'https://stories.example/?server=https://other.example/magid&story=oasis/oasis.xml&menus=minimize',
      answering(CLOSED, { status: 200 }), mount);

    expect(mount.mock.calls[0][1]).toMatchObject({
      baseUrl: 'https://other.example/magid', linkStory: 'oasis/oasis.xml', menus: 'minimize',
    });
  });

  it('keeps a story-bound client on its story and without menus whatever the link names', async () => {
    const mount = fakeMount();

    await startApp(document.createElement('div'), 'https://stories.example/?story=oasis/oasis.xml&menus=full',
      answering(BOUND, { status: 200 }), mount);

    const options = mount.mock.calls[0][1];
    expect([options.linkStory, options.story, options.chrome]).toEqual([undefined, 'hola/hola.xml', 'story']);
  });

  it('follows a link to any server when only the stories are closed', async () => {
    const mount = fakeMount();

    await startApp(document.createElement('div'), 'https://stories.example/?server=/magid',
      answering(JSON.stringify({ 'client-story-freedom': 'closed', 'client-stories': ['oasis/oasis.xml'] }), { status: 200 }), mount);

    expect(mount.mock.calls[0][1].baseUrl).toBe('https://stories.example/magid');
  });

  it('shows only the story with menus=none', async () => {
    const mount = fakeMount();

    await startApp(document.createElement('div'), 'https://stories.example/?story=oasis/oasis.xml&menus=none',
      answering('', { status: 404 }), mount);

    expect(mount.mock.calls[0][1]).toMatchObject({ chrome: 'story', linkStory: 'oasis/oasis.xml' });
  });

  it('passes on that the page was reloaded', async () => {
    const mount = fakeMount();

    await startApp(document.createElement('div'), 'https://stories.example/?story=oasis/oasis.xml',
      answering('', { status: 404 }), mount, true);

    expect(mount.mock.calls[0][1].reloaded).toBe(true);
  });

  it('without config.json mounts today\'s app, with the server the link names', async () => {
    const mount = fakeMount();

    await startApp(document.createElement('div'), 'https://stories.example/?magidServer=/magid',
      answering('', { status: 404 }), mount);

    expect(mount.mock.calls[0][1]).toEqual({ mode: 'app', baseUrl: 'https://stories.example/magid' });
  });

  it('shows a configuration it cannot follow instead of the app', async () => {
    const root = document.createElement('div');
    const mount = fakeMount();

    const handle = await startApp(root, 'https://stories.example/',
      answering(JSON.stringify({ 'client-story-freedom': 'bound' }), { status: 200 }), mount);

    expect(handle).toBeNull();
    expect(mount).not.toHaveBeenCalled();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Magid can\'t start');
  });
});
