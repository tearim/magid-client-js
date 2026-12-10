import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStylesheetSync, resolveStylesheetAnchors } from './stylesheets';

const BASE = 'https://stories.example/magid';

describe('resolveStylesheetAnchors', () => {
  it('resolves a single-quoted magid:// url with the client\'s server address', () => {
    const css = ".a { background: url('magid:///bundle/images/a.png'); }";
    expect(resolveStylesheetAnchors(css, BASE)).toBe(`.a { background: url('${BASE}/bundle/images/a.png'); }`);
  });

  it('resolves a double-quoted magid:// url', () => {
    const css = '.a { background: url("magid:///bundle/a.png"); }';
    expect(resolveStylesheetAnchors(css, BASE)).toBe(`.a { background: url("${BASE}/bundle/a.png"); }`);
  });

  it('resolves an unquoted magid:// url', () => {
    const css = '.a { background: url(magid:///bundle/a.png); }';
    expect(resolveStylesheetAnchors(css, BASE)).toBe(`.a { background: url(${BASE}/bundle/a.png); }`);
  });

  it('adds the file-request-token to a resolved url', () => {
    const css = ".a { background: url('magid:///bundle/a.png'); }";
    expect(resolveStylesheetAnchors(css, BASE, 'tok')).toBe(
      `.a { background: url('${BASE}/bundle/a.png?file-request-token=tok'); }`,
    );
  });

  it('resolves every magid:// url in the sheet', () => {
    const css = ".a { background: url('magid:///a.png'); } .b { background: url('magid:///b.png'); }";
    expect(resolveStylesheetAnchors(css, BASE)).toBe(
      `.a { background: url('${BASE}/a.png'); } .b { background: url('${BASE}/b.png'); }`,
    );
  });

  it('leaves other urls as they are', () => {
    const css = ".a { background: url('https://elsewhere.example/a.png'); } .b { background: url(data:image/png;base64,AA==); }";
    expect(resolveStylesheetAnchors(css, BASE, 'tok')).toBe(css);
  });
});

describe('createStylesheetSync', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.head.innerHTML = '';
  });

  function stubFetch(body: string) {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(body, { status: 200, headers: { 'Content-Type': 'text/css' } }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  async function settle() {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  }

  it('asks the server for the sheet as it is, without resolve-magid-protocol', async () => {
    const fetchMock = stubFetch('.a { color: red; }');
    const sync = createStylesheetSync({ container: document.head, scope: '#magid' });

    sync.sync([`${BASE}/bundle/css/web.css`], BASE, 'tok');
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requested = new URL(String(fetchMock.mock.calls[0][0]));
    expect(requested.searchParams.has('cmd')).toBe(false);
    expect(requested.searchParams.get('file-request-token')).toBe('tok');
  });

  it('puts the sheet in with its magid:// urls resolved by the client', async () => {
    stubFetch(".a { background: url('magid:///bundle/a.png'); }");
    const sync = createStylesheetSync({ container: document.head, scope: '#magid' });

    sync.sync([`${BASE}/bundle/css/web.css`], BASE, 'tok');
    await settle();

    const style = document.head.querySelector('style');
    expect(style, 'precondition: the sheet was put in').not.toBeNull();
    expect(style!.textContent).toContain(`url('${BASE}/bundle/a.png?file-request-token=tok')`);
    expect(style!.textContent).not.toContain('magid://');
  });
});
