import { describe, expect, it } from 'vitest';
import { parsePageLink, serverFromLink } from './pageLink';

describe('serverFromLink', () => {
  it('resolves a relative magidServer against the page origin', () => {
    expect(serverFromLink('https://tunnel.example.dev/?magidServer=/magid')).toBe('https://tunnel.example.dev/magid');
  });

  it('keeps an absolute magidServer', () => {
    expect(serverFromLink('https://tunnel.example.dev/?magidServer=http://stories.example.org:8090'))
      .toBe('http://stories.example.org:8090');
  });

  it('drops a trailing slash', () => {
    expect(serverFromLink('https://tunnel.example.dev/?magidServer=/magid/')).toBe('https://tunnel.example.dev/magid');
  });

  it('takes the short name server, before magidServer', () => {
    expect(serverFromLink('https://tunnel.example.dev/?magidServer=/old&server=magid')).toBe('https://tunnel.example.dev/magid');
  });

  it('is undefined when the link names no server', () => {
    expect(serverFromLink('https://tunnel.example.dev/')).toBeUndefined();
  });

  it('is undefined when magidServer is empty', () => {
    expect(serverFromLink('https://tunnel.example.dev/?magidServer=')).toBeUndefined();
  });
});

describe('parsePageLink', () => {
  it('reads every part of a link', () => {
    expect(parsePageLink('https://host.test/?server=/magid&story=aliasworld/alia.xml&menus=none&theme=dark')).toEqual({
      server: 'https://host.test/magid', story: 'aliasworld/alia.xml', menus: 'none', theme: 'dark',
    });
  });

  it('reads an encoded story id, without a leading slash', () => {
    expect(parsePageLink('https://host.test/?story=%2Fhola%2Fhola.xml').story).toBe('hola/hola.xml');
  });

  it('reads the default theme as the system’s', () => {
    expect(parsePageLink('https://host.test/?theme=default').theme).toBe('system');
  });

  it('leaves out what it doesn’t know', () => {
    expect(parsePageLink('https://host.test/?menus=some&theme=toString&story=')).toEqual({});
  });
});
