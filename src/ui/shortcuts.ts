import { shortcutsEnabled } from '../prefs';
import type { Ctx } from '../render/common';

interface ShortcutActions {
  /** M, Alt+M: the menu's other state; undefined where it can't change. */
  toggleMenu?: () => void;
  /** Esc, with nothing else for it to do: reading mode. */
  collapseMenu?: () => void;
  /** O, Alt+O; undefined where there are no Options. */
  openOptions?: () => void;
  /** A dialog is open: Esc and Tab are its own, and the letters do nothing. */
  dialogOpen: () => boolean;
}

// A story that handles keys itself claims the plain letters: <client-var name="story-keyboard" value="claimed" /> in its
// <config> (`free`, or nothing: it doesn't). The core drops the variables when another story is loaded.
const STORY_KEYBOARD = 'story-keyboard';

const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/**
 * The header's keyboard shortcuts (magid-ui-kit.md §14), as magid-client-rct's useShortcuts: on the instance's
 * key target, the window in the full app, the Magid area when embedded. Plain letters do nothing while the player types or a story has claimed the keyboard; the
 * Alt variants work then too. The Options switch turns all the letters off; Esc stays.
 */
export function listenToShortcuts(ctx: Ctx, actions: ShortcutActions): void {
  const { host, prefs, store, typingTexts } = ctx.magid;
  ctx.scope.listen(host.keyTarget, 'keydown', (event) => {
    const e = event as KeyboardEvent;
    // never a browser shortcut; AltGr is Ctrl+Alt on Windows
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || e.isComposing) return;
    const target = e.composedPath()[0];
    const element = target instanceof Element ? target : null;
    const { toggleMenu, collapseMenu, openOptions, dialogOpen } = actions;
    if (dialogOpen() || element?.closest('[role="dialog"]')) return;
    const editing = !!element?.closest(EDITABLE);

    if (e.key === 'Escape') {
      // a text still being typed out is skipped first (NarrationText); the next Esc collapses the menu
      if (!editing && !e.altKey && typingTexts.size === 0) collapseMenu?.();
      return;
    }
    const action = e.code === 'KeyM' ? toggleMenu : e.code === 'KeyO' ? openOptions : undefined;
    if (!action || !shortcutsEnabled(prefs)) return;
    if (!e.altKey && (editing || store.get().envVars[STORY_KEYBOARD]?.trim() === 'claimed')) return;
    e.preventDefault();
    action();
  });
}
