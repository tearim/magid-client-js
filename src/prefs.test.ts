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

  it('remembers a server’s name and its stories, newest first', () => {
    const h = history();
    h.add('http://a');
    h.setName('http://a', 'Alpha');
    h.addStory('http://a', 'oasis/oasis.xml', 'Oasis');
    h.addStory('http://a', 'memtest/memtest.xml');

    expect(h.entries()).toEqual([{
      url: 'http://a', name: 'Alpha',
      stories: [{ path: 'memtest/memtest.xml' }, { path: 'oasis/oasis.xml', name: 'Oasis' }],
    }]);
  });

  it('a story played again moves to the front, once', () => {
    const h = history();
    h.add('http://a');
    h.addStory('http://a', 'one.xml');
    h.addStory('http://a', 'two.xml');
    h.addStory('http://a', 'one.xml', 'One');

    expect(h.entries()[0].stories).toEqual([{ path: 'one.xml', name: 'One' }, { path: 'two.xml' }]);
  });

  it('keeps the last five stories of a server', () => {
    const h = history();
    h.add('http://a');
    for (let i = 1; i <= 7; i++) h.addStory('http://a', `s${i}.xml`);

    expect(h.entries()[0].stories.map((e) => e.path)).toEqual(['s7.xml', 's6.xml', 's5.xml', 's4.xml', 's3.xml']);
  });

  it('a server without details is listed by its address, with no stories', () => {
    const h = history();
    h.add('http://a');

    expect(h.entries()).toEqual([{ url: 'http://a', stories: [] }]);
  });

  it('reads the single last story an earlier version stored', () => {
    localStorage.setItem('server.address.history', '["http://a"]');
    localStorage.setItem('server.address.details', '{"http://a":{"name":"Alpha","story":"oasis/oasis.xml"}}');

    expect(history().entries()).toEqual([{ url: 'http://a', name: 'Alpha', stories: [{ path: 'oasis/oasis.xml' }] }]);
  });

  it('forgets the details of a server that falls off the history', () => {
    const h = history();
    h.add('http://old');
    h.setName('http://old', 'Old');
    for (let i = 0; i < 10; i++) h.add(`http://s${i}`);
    h.add('http://old');

    expect(h.entries()[0]).toEqual({ url: 'http://old', stories: [] });
  });

  it('ignores stored values it can’t read', () => {
    localStorage.setItem('server.address.history', '{"not":"a list"}');
    localStorage.setItem('server.address.details', 'garbage');

    expect(history().entries()).toEqual([]);
  });
});
