import { describe, expect, it, vi } from 'vitest';
import { loadRuntimeConfig, parseRuntimeConfig } from './runtimeConfig';

const PAGE = 'https://stories.example/play/index.html';
const BOUND = {
  'client-servers-freedom': 'bound',
  'client-server': '/magid',
  'client-story-freedom': 'bound',
  'client-story': 'versicherung-story/integria-versicherung.xml',
};

describe('parseRuntimeConfig', () => {
  it('reads a bound server and a bound story as a story-only client', () => {
    expect(parseRuntimeConfig(BOUND, PAGE)).toEqual({
      kind: 'config',
      options: {
        serverFreedom: 'bound',
        baseUrl: 'https://stories.example/magid',
        story: 'versicherung-story/integria-versicherung.xml',
        storyBound: true,
        chrome: 'story',
      },
    });
  });

  it('keeps an absolute server address, without a trailing slash', () => {
    const result = parseRuntimeConfig({ ...BOUND, 'client-server': 'https://other.example/magid/' }, PAGE);

    expect(result.kind === 'config' && result.options.baseUrl).toBe('https://other.example/magid');
  });

  it('leaves the story to the server when none is named', () => {
    const { 'client-story': _omitted, ...withoutStory } = BOUND;
    void _omitted;

    const result = parseRuntimeConfig(withoutStory, PAGE);

    expect(result.kind).toBe('config');
    expect(result.kind === 'config' && result.options.story).toBeUndefined();
  });

  it('ignores case and spaces in a freedom', () => {
    const result = parseRuntimeConfig({ ...BOUND, 'client-servers-freedom': ' Bound ' }, PAGE);

    expect(result.kind).toBe('config');
  });

  it('reads open and open as no configuration', () => {
    expect(parseRuntimeConfig({ 'client-servers-freedom': 'open', 'client-story-freedom': 'open' }, PAGE))
      .toEqual({ kind: 'none' });
  });

  it('reads an empty object as no configuration', () => {
    expect(parseRuntimeConfig({}, PAGE)).toEqual({ kind: 'none' });
  });

  it('refuses a bound story on a server that is not bound', () => {
    const result = parseRuntimeConfig({ 'client-story-freedom': 'bound' }, PAGE);

    expect(result.kind).toBe('error');
    expect(result.kind === 'error' && result.message).toContain('needs client-servers-freedom "bound"');
  });

  it('refuses a bound server without its address', () => {
    const { 'client-server': _omitted, ...withoutServer } = BOUND;
    void _omitted;

    const result = parseRuntimeConfig(withoutServer, PAGE);

    expect(result.kind === 'error' && result.message).toContain('needs client-server');
  });

  it('refuses an unknown freedom, naming the key', () => {
    const result = parseRuntimeConfig({ ...BOUND, 'client-story-freedom': 'locked' }, PAGE);

    expect(result.kind === 'error' && result.message).toContain('client-story-freedom: "locked"');
  });

  it('reads closed servers as their pool, each address resolved against the page', () => {
    const result = parseRuntimeConfig({
      'client-servers-freedom': 'closed',
      'client-servers': ['/magid', ' https://other.example/magid/ '],
    }, PAGE);

    expect(result).toEqual({
      kind: 'config',
      options: { serverFreedom: 'closed', servers: ['https://stories.example/magid', 'https://other.example/magid'] },
    });
  });

  it('refuses closed servers without a pool', () => {
    const result = parseRuntimeConfig({ 'client-servers-freedom': 'closed' }, PAGE);

    expect(result.kind === 'error' && result.message).toContain('client-servers must list');
  });

  it('refuses closed servers with an empty pool', () => {
    const result = parseRuntimeConfig({ 'client-servers-freedom': 'closed', 'client-servers': [] }, PAGE);

    expect(result.kind === 'error' && result.message).toContain('client-servers must list');
  });

  it('refuses a pool entry that is not an address', () => {
    const result = parseRuntimeConfig({ 'client-servers-freedom': 'closed', 'client-servers': ['/magid', 42] }, PAGE);

    expect(result.kind === 'error' && result.message).toContain('"42" is not one');
  });

  it('reads a bound server with open stories as a full client on that server', () => {
    const result = parseRuntimeConfig({ 'client-servers-freedom': 'bound', 'client-server': '/magid' }, PAGE);

    expect(result).toEqual({
      kind: 'config',
      options: { serverFreedom: 'bound', baseUrl: 'https://stories.example/magid' },
    });
  });

  it('reads a bound server with closed stories', () => {
    const result = parseRuntimeConfig({
      'client-servers-freedom': 'bound',
      'client-server': '/magid',
      'client-story-freedom': 'closed',
      'client-stories': ['oasis/oasis.xml', ' hola/hola.xml '],
    }, PAGE);

    expect(result).toEqual({
      kind: 'config',
      options: {
        serverFreedom: 'bound', baseUrl: 'https://stories.example/magid', stories: ['oasis/oasis.xml', 'hola/hola.xml'],
      },
    });
  });

  it('reads open servers with closed stories', () => {
    const result = parseRuntimeConfig({ 'client-story-freedom': 'closed', 'client-stories': ['oasis/oasis.xml'] }, PAGE);

    expect(result).toEqual({ kind: 'config', options: { serverFreedom: 'open', stories: ['oasis/oasis.xml'] } });
  });

  it('refuses closed stories without a pool', () => {
    const result = parseRuntimeConfig({ 'client-story-freedom': 'closed', 'client-stories': 'oasis/oasis.xml' }, PAGE);

    expect(result.kind === 'error' && result.message).toContain('client-stories must list');
  });

  it('reads story-only controls on an otherwise open client', () => {
    expect(parseRuntimeConfig({ 'client-controls': 'story-only' }, PAGE))
      .toEqual({ kind: 'config', options: { serverFreedom: 'open', chrome: 'story' } });
  });

  it('keeps the closed stories of a story-only client', () => {
    const result = parseRuntimeConfig({
      'client-controls': 'story-only', 'client-story-freedom': 'closed', 'client-stories': ['oasis/oasis.xml'],
    }, PAGE);

    expect(result).toEqual({
      kind: 'config', options: { serverFreedom: 'open', chrome: 'story', stories: ['oasis/oasis.xml'] },
    });
  });

  it('reads full controls as the default', () => {
    expect(parseRuntimeConfig({ 'client-controls': 'full' }, PAGE)).toEqual({ kind: 'none' });
  });

  it('refuses unknown controls, naming the key', () => {
    const result = parseRuntimeConfig({ 'client-controls': 'storyonly' }, PAGE);

    expect(result.kind === 'error' && result.message).toContain('client-controls: "storyonly"');
  });

  it('reads the server of an open client as the one it starts on', () => {
    expect(parseRuntimeConfig({ 'client-server': '/magid' }, PAGE)).toEqual({
      kind: 'config', options: { serverFreedom: 'open', defaultServer: 'https://stories.example/magid' },
    });
  });

  it('refuses a configuration that is not an object', () => {
    expect(parseRuntimeConfig(['bound'], PAGE).kind).toBe('error');
  });

  it('refuses a blank story name', () => {
    const result = parseRuntimeConfig({ ...BOUND, 'client-story': '  ' }, PAGE);

    expect(result.kind === 'error' && result.message).toContain('client-story');
  });
});

describe('loadRuntimeConfig', () => {
  function answering(body: string, init: ResponseInit) {
    return vi.fn<typeof fetch>(async () => new Response(body, init));
  }

  it('reads config.json beside the page, not from the cache', async () => {
    const fetchMock = answering(JSON.stringify(BOUND), { status: 200, headers: { 'Content-Type': 'application/json' } });

    const result = await loadRuntimeConfig(fetchMock, PAGE);

    expect(result.kind).toBe('config');
    expect(fetchMock).toHaveBeenCalledWith('https://stories.example/play/config.json', { cache: 'no-store' });
  });

  it('reads a missing file as no configuration', async () => {
    expect(await loadRuntimeConfig(answering('', { status: 404 }), PAGE)).toEqual({ kind: 'none' });
  });

  it('reads an HTML page in its place as no configuration', async () => {
    const fetchMock = answering('<!doctype html><html></html>', {
      status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });

    expect(await loadRuntimeConfig(fetchMock, PAGE)).toEqual({ kind: 'none' });
  });

  it('reads a failed request as no configuration', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => { throw new TypeError('network'); });

    expect(await loadRuntimeConfig(fetchMock, PAGE)).toEqual({ kind: 'none' });
  });

  it('refuses a file that is not JSON', async () => {
    const result = await loadRuntimeConfig(answering('{ bound', { status: 200, headers: { 'Content-Type': 'application/json' } }), PAGE);

    expect(result).toEqual({ kind: 'error', message: 'config.json is not valid JSON' });
  });
});
