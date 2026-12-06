import { describe, expect, it } from 'vitest';
import { serverFromLink } from './options';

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

  it('is undefined when the link names no server', () => {
    expect(serverFromLink('https://tunnel.example.dev/')).toBeUndefined();
  });

  it('is undefined when magidServer is empty', () => {
    expect(serverFromLink('https://tunnel.example.dev/?magidServer=')).toBeUndefined();
  });
});
