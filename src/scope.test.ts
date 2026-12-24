import { describe, it, expect, vi, afterEach } from 'vitest';
import { Scope } from './scope';

describe('Scope: where an exception goes', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('to the handler of the scope it came from', () => {
    const scope = new Scope();
    const handler = vi.fn();
    scope.catchErrors(handler);

    scope.run(() => { throw new Error('boom'); });

    expect(handler).toHaveBeenCalledWith(new Error('boom'));
  });

  it("to the nearest handler up the scopes, from a child's timer", () => {
    vi.useFakeTimers();
    const outer = new Scope();
    const scene = outer.child();
    const handler = vi.fn();
    scene.catchErrors(handler);

    scene.child().child().timeout(() => { throw new Error('later'); }, 10);
    vi.advanceTimersByTime(10);

    expect(handler).toHaveBeenCalledWith(new Error('later'));
  });

  it('on, thrown, when no scope has a handler', () => {
    const scope = new Scope().child();

    expect(() => scope.run(() => { throw new Error('boom'); })).toThrow('boom');
  });

  it("from a listener (listen), and not from one whose scope has ended", () => {
    const scope = new Scope();
    const handler = vi.fn();
    scope.catchErrors(handler);
    const target = new EventTarget();
    const listener = vi.fn(() => { throw new Error('heard'); });
    scope.listen(target, 'ping', listener);

    target.dispatchEvent(new Event('ping'));
    scope.dispose();
    target.dispatchEvent(new Event('ping'));

    expect(listener).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(new Error('heard'));
  });
});
