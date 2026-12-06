import { describe, it, expect, beforeEach } from 'vitest';
import { createPrefs, createUrlHistory } from './prefs';

describe('server history', () => {
  beforeEach(() => localStorage.clear());

  const history = () => createUrlHistory(createPrefs());

  it('lists the servers newest first', () => {
    const h = history();
    h.add('http://a');
    h.add('http://b');
    h.add('http://a');

    expect(h.get()).toEqual(['http://a', 'http://b']);
  });

  it('remembers a server’s name and its last story', () => {
    const h = history();
    h.add('http://a');
    h.setName('http://a', 'Alpha');
    h.setStory('http://a', 'oasis/oasis.xml');
    h.setStory('http://a', 'memtest/memtest.xml');

    expect(h.entries()).toEqual([{ url: 'http://a', name: 'Alpha', story: 'memtest/memtest.xml' }]);
  });

  it('a server without details is listed by its address only', () => {
    const h = history();
    h.add('http://a');

    expect(h.entries()).toEqual([{ url: 'http://a' }]);
  });

  it('forgets the details of a server that falls off the history', () => {
    const h = history();
    h.add('http://old');
    h.setName('http://old', 'Old');
    for (let i = 0; i < 10; i++) h.add(`http://s${i}`);
    h.add('http://old');

    expect(h.entries()[0]).toEqual({ url: 'http://old' });
  });

  it('ignores stored values it can’t read', () => {
    localStorage.setItem('server.address.history', '{"not":"a list"}');
    localStorage.setItem('server.address.details', 'garbage');

    expect(history().entries()).toEqual([]);
  });
});
