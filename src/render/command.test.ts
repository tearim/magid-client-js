import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { CommandResponse } from '@magiden/client-core';
import { PREF_KEYS } from '../prefs';
import { testCtx } from '../test/helpers';
import { renderCommandButton } from './command';

// magid-client-rct's CommandButton.test.tsx, without React.

const W = { key: 'w', ctrl: false, alt: false, shift: false, label: 'W', aria: 'W' };
const UP = { key: 'ArrowUp', ctrl: false, alt: false, shift: false, label: 'ArrowUp', aria: 'ArrowUp' };
const M = { key: 'm', ctrl: false, alt: false, shift: false, label: 'M', aria: 'M' };

function command(fields: Record<string, unknown> = {}): CommandResponse {
  return { 'command-name': 'north', 'command-description': 'Go north', 'command-hotkeys': [W, UP], ...fields } as CommandResponse;
}

describe('command button: hotkeys', () => {
  let ctx: ReturnType<typeof testCtx>;
  let send: ReturnType<typeof vi.fn<(reply: string) => Promise<void>>>;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    ctx = testCtx();
    send = vi.fn<(reply: string) => Promise<void>>(() => Promise.resolve());
    ctx.magid.send = send;
  });

  afterEach(() => {
    ctx.dispose();
    vi.useRealTimers();
  });

  const render = (data: CommandResponse) => {
    const node = renderCommandButton(ctx, data);
    ctx.root.appendChild(node);
    return node;
  };

  function press(init: KeyboardEventInit, target: EventTarget = ctx.root): KeyboardEvent {
    const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init });
    target.dispatchEvent(e);
    return e;
  }

  const button = () => ctx.root.querySelector('button');

  it('picks the choice with its hotkey', () => {
    render(command());
    press({ key: 'w', code: 'KeyW' });
    expect(send).toHaveBeenCalledWith('north');
  });

  it('picks the choice with its second hotkey', () => {
    render(command());
    press({ key: 'ArrowUp', code: 'ArrowUp' });
    expect(send).toHaveBeenCalledWith('north');
  });

  it('marks the key event as handled', () => {
    render(command());
    expect(press({ key: 'w', code: 'KeyW' }).defaultPrevented).toBe(true);
  });

  it('another key does not pick it', () => {
    render(command());
    press({ key: 's', code: 'KeyS' });
    expect(send).not.toHaveBeenCalled();
  });

  it('names its hotkeys in aria-keyshortcuts and its tooltip', () => {
    render(command());
    expect(button()?.getAttribute('aria-keyshortcuts')).toBe('W ArrowUp');
    expect(button()?.getAttribute('title')).toBe('Key: W or ArrowUp');
  });

  it('a choice without hotkeys has neither attribute', () => {
    render(command({ 'command-hotkeys': undefined }));
    expect(button()?.hasAttribute('aria-keyshortcuts')).toBe(false);
    expect(button()?.hasAttribute('title')).toBe(false);
  });

  it('a deferred choice takes its hotkey only once it is shown', () => {
    render(command({ 'command-defer': '500' }));
    press({ key: 'w', code: 'KeyW' });
    expect(send).not.toHaveBeenCalled(); // precondition: still deferred

    vi.advanceTimersByTime(500);
    press({ key: 'w', code: 'KeyW' });
    expect(send).toHaveBeenCalledWith('north');
  });

  it('does nothing while a request runs', () => {
    render(command());
    ctx.magid.store.set({ isLoading: true });
    press({ key: 'w', code: 'KeyW' });
    expect(send).not.toHaveBeenCalled();
  });

  it('does nothing when the shortcuts are switched off in Options', () => {
    ctx.magid.prefs.set(PREF_KEYS.SHORTCUTS, 'false');
    render(command());
    press({ key: 'w', code: 'KeyW' });
    expect(send).not.toHaveBeenCalled();
  });

  it('does nothing when the story hotkeys are switched off in Options', () => {
    ctx.magid.prefs.set(PREF_KEYS.STORY_HOTKEYS, 'false');
    render(command());
    press({ key: 'w', code: 'KeyW' });
    expect(send).not.toHaveBeenCalled();
  });

  it('does nothing while the player types in a field', () => {
    const input = document.createElement('input');
    ctx.root.appendChild(input);
    render(command());
    press({ key: 'w', code: 'KeyW' }, input);
    expect(send).not.toHaveBeenCalled();
  });

  it('stops listening once its scope ends', () => {
    render(command());
    ctx.scope.dispose();
    press({ key: 'w', code: 'KeyW' });
    expect(send).not.toHaveBeenCalled();
  });

  it("a story's M is handled before the client's M", () => {
    render(command({ 'command-hotkeys': [M] }));
    const e = press({ key: 'm', code: 'KeyM' });
    expect(send).toHaveBeenCalledWith('north');
    expect(e.defaultPrevented).toBe(true); // the client's shortcuts leave a handled event alone
  });

  it("Alt+M stays the client's", () => {
    render(command({ 'command-hotkeys': [{ ...M, alt: true }] }));
    press({ key: 'm', code: 'KeyM', altKey: true });
    expect(send).not.toHaveBeenCalled();
  });

  it('of two choices with one hotkey, only one is picked', () => {
    render(command({ 'command-name': 'a' }));
    render(command({ 'command-name': 'b' }));
    press({ key: 'w', code: 'KeyW' });
    expect(send).toHaveBeenCalledTimes(1);
  });
});
