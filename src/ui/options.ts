import { h, replaceChildren } from '../dom/h';
import { storyAllowed } from '../options';
import { PREF_KEYS, shortcutsEnabled } from '../prefs';
import { watch, watchAll, type Ctx } from '../render/common';
import { dialogFocus } from './dialogFocus';
import { getThemePref, setThemePref, type ThemePref } from './theme';

const THEME_CHOICES: [ThemePref, string][] = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];

export interface OptionsDialogProps {
  onBaseUrlChange: (url: string) => void;
  onClose: () => void;
  onMessage: (text: string) => void;
  onOpenStats: () => void;
  focusOnUrl: boolean;
}

// The player's runtime options: server address (with history), the theme, story XML (select and arm), toggles, music
// volume. The UI kit's modal (magid-ui-kit.md §5.11), as magid-client-rct's OptionsModal.
export function renderOptionsDialog(ctx: Ctx, props: OptionsDialogProps): HTMLElement {
  const { magid } = ctx;
  const { prefs } = magid;
  const state = magid.store.get();

  const serverAddr = h('input', {
    type: 'text', class: 'mg-input mg-ghost', placeholder: 'http://localhost:8090',
    value: prefs.get(PREF_KEYS.SERVER_ADDRESS, state.baseUrl), attrs: { list: 'magid-url-history' },
  });
  const history = h('datalist', { id: 'magid-url-history' }, ...magid.urlHistory.get().map((u) => h('option', { value: u })));

  // With closed or bound servers (config.json) the client's servers are fixed: there is no address to set here. With
  // closed stories, only the client's are listed.
  const serversFixed = magid.options.serverFreedom !== 'open';
  const savedXml = prefs.get(PREF_KEYS.STORY_XML);
  let selectedXml = savedXml && storyAllowed(magid.options, savedXml) ? savedXml : '';
  const xmlSelect = h('select', { id: 'mg-xml', class: 'mg-select mg-ghost', on: { change: () => { selectedXml = xmlSelect.value; showXml(); } } });
  const refresh = h('button', {
    class: 'mg-btn mg-ghost mg-btn--icon mg-btn--neutral', title: 'Refresh XML list from server',
    attrs: { 'aria-label': 'Refresh XML list from server' },
    on: {
      click: async () => {
        refresh.disabled = true;
        refresh.textContent = '…';
        await magid.client.refreshXmlList();
        refresh.disabled = false;
        refresh.textContent = '↻';
      },
    },
  }, '↻');
  // Arm sets the story in the current session (it shows with the next scene); ▶ Begin connects if needed, arms it and
  // starts it
  const arm = h('button', { class: 'mg-btn mg-btn--sm mg-ghost mg-btn--neutral', on: { click: () => void armXml() } }, 'Arm');
  const begin = h('button', { class: 'mg-btn mg-btn--sm mg-ghost mg-btn--confirm', on: { click: () => void beginXml() } }, '▶ Begin');
  const notConnected = h('p', { class: 'mg-field__hint' }, 'Not connected: ▶ Begin connects first.');
  let busy = false;
  const activeHint = h('p', { class: 'mg-field__hint' });
  const showXml = () => {
    const hasSession = !!magid.store.get().sessionId;
    arm.disabled = !selectedXml || busy || !hasSession;
    arm.title = hasSession ? '' : 'Not connected: ▶ Begin connects first';
    begin.disabled = !selectedXml || busy;
    notConnected.hidden = hasSession;
    activeHint.hidden = !selectedXml;
    activeHint.textContent = `Active XML: ${selectedXml}`;
  };
  watch(ctx, (s) => s.sessionId, () => showXml());
  watch(ctx, (s) => s.xmlList, (xmlList) => {
    replaceChildren(xmlSelect,
      h('option', { value: '' }, '— none —'),
      ...(Array.isArray(xmlList) ? xmlList : []).filter((x) => storyAllowed(magid.options, x.path)).map((x) => h('option', { value: x.path }, x.name || x.path)),
    );
    xmlSelect.value = selectedXml;
  });
  showXml();

  const setBusy = (on: boolean) => {
    busy = on;
    arm.textContent = on ? 'Arming…' : 'Arm';
    showXml();
  };

  const armXml = async () => {
    if (!selectedXml) return;
    setBusy(true);
    try {
      if (!(await magid.selectStory(selectedXml))) {
        // Server rejected the XML (e.g. a parse error) — the message/block state is already shown; stay open.
        setBusy(false);
        return;
      }
      prefs.set(PREF_KEYS.STORY_XML, selectedXml);
      const entry = magid.store.get().xmlList.find((x) => x.path === selectedXml);
      const fileName = selectedXml.split(/[\\/]/).pop() || selectedXml;
      props.onMessage(`XML armed: ${entry?.name || fileName} (${entry?.absolutePath || selectedXml})`);
      props.onClose();
    } catch {
      props.onMessage('Failed to arm XML');
      setBusy(false);
    }
  };

  // ▶ Begin: connect if needed, arm the story and show it (the instance's beginStory)
  const beginXml = async () => {
    if (!selectedXml) return;
    setBusy(true);
    try {
      if (!(await magid.beginStory(selectedXml))) { setBusy(false); return; }
      const entry = magid.store.get().xmlList.find((x) => x.path === selectedXml);
      props.onMessage(`Story begun: ${entry?.name || selectedXml.split(/[\\/]/).pop() || selectedXml}`);
      props.onClose();
    } catch {
      props.onMessage('Failed to begin the story');
      setBusy(false);
    }
  };

  const check = (key: string, label: string) => {
    const box = h('input', { type: 'checkbox', checked: prefs.getBoolean(key) });
    return { box, row: h('label', { class: 'mg-check' }, box, label) };
  };
  const startupArm = check(PREF_KEYS.STARTUP_ARM_XML, 'Auto-load XML on startup');
  const ignoreTimelines = check(PREF_KEYS.NARRATION_IGNORE_TIMELINES, 'Ignore narration timelines');
  const ignoreTextTL = check(PREF_KEYS.NARRATION_IGNORE_TEXT_TL, 'Ignore text timelines (skip typewriter)');
  const ignoreMaximize = check(PREF_KEYS.VIEWPORT_IGNORE_MAXIMIZE, 'Ignore maximization requests');
  const shortcuts = h('input', { type: 'checkbox', checked: shortcutsEnabled(prefs) });
  const storyHotkeys = h('input', {
    type: 'checkbox', checked: prefs.get(PREF_KEYS.STORY_HOTKEYS, 'true') !== 'false', disabled: !shortcuts.checked,
  });
  ctx.scope.listen(shortcuts, 'change', () => { storyHotkeys.disabled = !shortcuts.checked; });
  const debugConnectivity = check(PREF_KEYS.DEBUG_ALWAYS_ALLOW_CONNECTIVITY, 'Debug mode: Always allow connectivity');

  const storedVolume = parseFloat(prefs.get(PREF_KEYS.MUSIC_VOLUME, ''));
  const volume = h('input', {
    type: 'range', min: '0', max: '1', step: '0.01', class: 'mg-slider',
    value: String(isNaN(storedVolume) ? 0.8 : storedVolume),
    on: { input: () => showVolume() },
  });
  const volumeLabel = document.createTextNode('');
  const showVolume = () => { volumeLabel.textContent = `Music volume (${Math.round(parseFloat(volume.value) * 100)}%)`; };
  showVolume();

  const save = () => {
    if (!serversFixed) prefs.set(PREF_KEYS.SERVER_ADDRESS, serverAddr.value);
    prefs.set(PREF_KEYS.STORY_XML, selectedXml);
    prefs.setBoolean(PREF_KEYS.STARTUP_ARM_XML, startupArm.box.checked);
    prefs.setBoolean(PREF_KEYS.NARRATION_IGNORE_TIMELINES, ignoreTimelines.box.checked);
    prefs.setBoolean(PREF_KEYS.NARRATION_IGNORE_TEXT_TL, ignoreTextTL.box.checked);
    prefs.setBoolean(PREF_KEYS.VIEWPORT_IGNORE_MAXIMIZE, ignoreMaximize.box.checked);
    prefs.setBoolean(PREF_KEYS.DEBUG_ALWAYS_ALLOW_CONNECTIVITY, debugConnectivity.box.checked);
    prefs.setBoolean(PREF_KEYS.SHORTCUTS, shortcuts.checked);
    prefs.setBoolean(PREF_KEYS.STORY_HOTKEYS, storyHotkeys.checked);
    prefs.setDouble(PREF_KEYS.MUSIC_VOLUME, parseFloat(volume.value));
    if (!serversFixed) props.onBaseUrlChange(serverAddr.value);
    props.onClose();
  };

  // the theme (magid-ui-kit.md §3.4): saved at once; Cancel doesn't revert it
  const theme = h('fieldset', { class: 'mg-segmented', attrs: { role: 'radiogroup', 'aria-label': 'Theme' } },
    h('legend', { class: 'mg-field__label' }, 'Theme'));
  const themeLabels: HTMLLabelElement[] = [];
  const showTheme = (pref: ThemePref) =>
    themeLabels.forEach((label, i) => label.classList.toggle('is-checked', THEME_CHOICES[i][0] === pref));
  for (const [value, label] of THEME_CHOICES) {
    const radio = h('input', {
      type: 'radio', name: 'mg-theme', value, checked: getThemePref() === value,
      on: { change: () => { setThemePref(value); showTheme(value); } },
    });
    const row = h('label', null, radio, ` ${label}`);
    themeLabels.push(row);
    theme.appendChild(row);
  }
  showTheme(getThemePref());

  const storySection = h('div', { class: 'mg-options-storySection' },
    h('div', { class: 'mg-field' },
      h('div', { class: 'mg-row', style: { alignItems: 'center' } },
        h('label', { class: 'mg-field__label', attrs: { for: 'mg-xml' } }, 'Story XML'),
        refresh,
      ),
      xmlSelect,
      h('div', { class: 'mg-row' }, arm, begin),
      notConnected,
    ),
    activeHint,
    startupArm.row,
  );
  const statsButton = h('button', { class: 'mg-btn mg-btn--sm mg-ghost mg-btn--neutral', on: { click: props.onOpenStats } }, 'Server Stats');
  // the server's allowed-commands (can) and the caller's categories (mayUse) must both allow a control
  watchAll(ctx, [(s) => s.allowedCommands], () => {
    storySection.hidden = !(magid.client.can('set-xml') && magid.client.mayUse('choose-story'));
    statsButton.hidden = !(magid.client.can('server-stats') && magid.client.mayUse('monitor'));
  });

  const modal = h('div', { class: 'mg-modal', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mg-opt-title' } },
    // the content scrolls inside the frame (.mg-modal__body), not the dialog with its frame
    h('div', { class: 'mg-modal__body' },
    h('h2', { id: 'mg-opt-title', class: 'mg-modal__title' }, 'Options'),
    serversFixed ? null
      : h('label', { class: 'mg-field' }, h('span', { class: 'mg-field__label' }, 'Server address'), serverAddr, history),
    theme,
    storySection,
    ignoreTimelines.row,
    ignoreTextTL.row,
    ignoreMaximize.row,
    h('label', { class: 'mg-check' }, shortcuts, 'Keyboard shortcuts (M: menu, O: Options)'),
    h('label', { class: 'mg-check' }, storyHotkeys, 'Story hotkeys: keys a story gives its choices'),
    debugConnectivity.row,
    h('label', { class: 'mg-field' }, h('span', { class: 'mg-field__label' }, volumeLabel), volume),
    h('div', { class: 'mg-modal__actions' },
      statsButton,
      h('button', { class: 'mg-btn mg-btn--sm mg-ghost mg-btn--confirm', on: { click: save } }, 'Save'),
      h('button', { class: 'mg-btn mg-btn--sm mg-ghost mg-btn--neutral', on: { click: props.onClose } }, 'Cancel'),
    ),
    h('p', { class: 'mg-modal__footer' }, `Magid JS client ${__APP_VERSION__} · client core ${__CORE_VERSION__}`),
    ),
  );
  const backdrop = h('div', { class: 'mg-backdrop mg-chrome', on: { click: (e) => { if (e.target === backdrop) props.onClose(); } } }, modal);
  if (props.focusOnUrl) ctx.scope.timeout(() => serverAddr.focus(), 0);
  // focus inside, Tab trapped, Esc closes, focus back to the opener (magid-ui-kit.md §5.11)
  dialogFocus(ctx.scope, modal, props.onClose);
  return backdrop;
}
