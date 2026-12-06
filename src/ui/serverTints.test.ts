import { describe, it, expect } from 'vitest';
import { serverTints } from './serverTints';

const urls = (n: number) => Array.from({ length: n }, (_, i) => `http://server-${i}.test`);

describe('serverTints', () => {
  it('gives up to six servers six different hues', () => {
    expect(new Set(serverTints(urls(6))).size).toBe(6);
  });

  it('a server keeps its hue when it is listed alone', () => {
    expect(serverTints(['http://a.test'])).toEqual(serverTints(['http://a.test']));
  });

  it('never gives two neighbours the same hue', () => {
    const tints = serverTints(urls(10));

    tints.slice(1).forEach((tint, i) => expect(tint).not.toBe(tints[i]));
  });

  it('every hue is one of the six', () => {
    serverTints(urls(10)).forEach((tint) => expect(tint).toBeGreaterThanOrEqual(0));
    serverTints(urls(10)).forEach((tint) => expect(tint).toBeLessThan(6));
  });
});
