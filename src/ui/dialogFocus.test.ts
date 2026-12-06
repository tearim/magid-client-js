import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Scope } from '../scope';
import { dialogFocus } from './dialogFocus';

describe('dialogFocus', () => {
  let opener: HTMLButtonElement;
  let dialog: HTMLDivElement;
  let scope: Scope;
  let closed: number;

  beforeEach(() => {
    vi.useFakeTimers();
    opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    dialog = document.createElement('div');
    dialog.innerHTML = '<button>first</button><button>last</button>';
    scope = new Scope();
    closed = 0;
  });

  afterEach(() => {
    scope.dispose();
    dialog.remove();
    opener.remove();
    vi.useRealTimers();
  });

  const open = () => {
    dialogFocus(scope, dialog, () => { closed++; });
    document.body.appendChild(dialog);
    vi.runOnlyPendingTimers();
  };
  const key = (k: string, shiftKey = false) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true }));

  it('moves focus into the dialog when it opens', () => {
    open();

    expect(document.activeElement?.textContent).toBe('first');
  });

  it('Tab from the last control goes back to the first', () => {
    open();
    dialog.querySelectorAll('button')[1].focus();

    key('Tab');

    expect(document.activeElement?.textContent).toBe('first');
  });

  it('Shift+Tab from the first control goes to the last', () => {
    open();

    key('Tab', true);

    expect(document.activeElement?.textContent).toBe('last');
  });

  it('Esc closes the dialog', () => {
    open();

    key('Escape');

    expect(closed).toBe(1);
  });

  it('closing gives focus back to the opener', () => {
    open();

    scope.dispose();

    expect(document.activeElement).toBe(opener);
  });
});
