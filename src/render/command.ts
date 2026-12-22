import { parseMagidCss, type CommandResponse } from '@magiden/client-core';
import { h, setStyle } from '../dom/h';
import { hotkeysAria, hotkeysOf, hotkeysTitle, matchesHotkey, mayPickChoice, type Hotkey } from '../hotkeys';
import { storyHotkeysEnabled } from '../prefs';
import { deferMsOf, watch, watchImpliedClasses, type Ctx } from './common';

// A story choice: sends its command-name as a reply to the story; disabled while a request runs.
export function renderCommandButton(ctx: Ctx, data: CommandResponse, positionClass?: string): Node {
  const reply = data['command-name'] ?? (data as unknown as Record<string, string>)['command-text'] ?? '';
  const hotkeys = hotkeysOf(data);
  const button = h('button', {
    attrs: { 'aria-label': data['command-description'] },
    on: { click: () => { void ctx.magid.send(reply); } },
  }, data['command-description']);
  const aria = hotkeysAria(hotkeys);
  if (aria) button.setAttribute('aria-keyshortcuts', aria);
  const title = hotkeysTitle(hotkeys);
  if (title) button.title = title;
  setStyle(button, data['command-css'] ? parseMagidCss(data['command-css']) : undefined);
  watchImpliedClasses(ctx, data['command-class'], (classes) => {
    button.className = ['magid-common-button', classes, positionClass].filter(Boolean).join(' ');
  });
  watch(ctx, (s) => s.isLoading, (isLoading) => { button.disabled = isLoading; });

  const deferMs = deferMsOf(data['command-defer']);
  if (deferMs === 0) {
    listenToHotkeys(ctx, hotkeys, reply);
    return button;
  }
  const placeholder = document.createComment('magid command');
  ctx.scope.timeout(() => {
    placeholder.replaceWith(button);
    listenToHotkeys(ctx, hotkeys, reply);
  }, deferMs);
  return placeholder;
}

// The choice's hotkeys, while it is on screen, as magid-client-rct's CommandButton. In the capture phase, so that they
// come before the client's own letters (listenToShortcuts leaves a handled event alone). Options turns them off: Story
// hotkeys, or Keyboard shortcuts.
function listenToHotkeys(ctx: Ctx, hotkeys: Hotkey[], reply: string): void {
  if (hotkeys.length === 0) return;
  const { host, prefs, store } = ctx.magid;
  const onKey = (event: Event) => {
    const e = event as KeyboardEvent;
    if (!mayPickChoice(e) || !hotkeys.some((hk) => matchesHotkey(e, hk))) return;
    if (!storyHotkeysEnabled(prefs) || store.get().isLoading) return;
    e.preventDefault();
    void ctx.magid.send(reply);
  };
  host.keyTarget.addEventListener('keydown', onKey, true);
  ctx.scope.add(() => host.keyTarget.removeEventListener('keydown', onKey, true));
}
