import { parseMagidCss, type DetachedElementResponse } from '@magiden/client-core';
import { h, setStyle } from '../dom/h';
import { renderMagidImage } from './image';
import { watch, watchImpliedClasses, type Ctx } from './common';

// Single source of truth: maps element-type → renderer. Add new detached element types here only.
const DETACHED_ELEMENT_RENDERERS: Record<string, (ctx: Ctx, data: DetachedElementResponse) => Node | null> = {
  input: (ctx, data) => renderInput(ctx, data),
  image: (ctx, data) => renderMagidImage(ctx, data),
};

export function renderDetached(ctx: Ctx, data: DetachedElementResponse): Node | null {
  const render = DETACHED_ELEMENT_RENDERERS[data['element-type']];
  if (!render) {
    console.warn(`[magid] Unknown detached element-type: ${data['element-type']}`);
    return null;
  }
  // A field is the same field for the whole scene (by its name, unique in a scene): when an update of the scene draws
  // the text around it again, the same element goes back in, with what was typed (the focus: render/root.ts).
  const name = data['input-name'];
  if (data['element-type'] === 'input' && name && ctx.scene) {
    return ctx.scene.keep(`input:${name}`, (sceneCtx) => render(sceneCtx, data));
  }
  return render(ctx, data);
}

type InputField = HTMLInputElement | HTMLTextAreaElement;

interface InputType {
  create(id: string, name: string): InputField;
  read(input: InputField): string;
  write(input: InputField, value: string): void;
}

const byValue = {
  read: (input: InputField) => input.value,
  write: (input: InputField, value: string) => { if (input.value !== value) input.value = value; },
};

const text = (type: string): InputType => ({
  create: (id, name) => h('input', { id, name: `user-input-${name}`, type }),
  ...byValue,
});

// Single source of truth: maps input-type → renderer. Add new input types here only.
const INPUT_TYPES: Record<string, InputType> = {
  text: text('text'),
  number: text('number'),
  // type="text-area": several lines; Enter starts a new line, it doesn't send
  'text-area': {
    create: (id, name) => h('textarea', { id, name: `user-input-${name}` }),
    ...byValue,
  },
  checkbox: {
    create: (id, name) => h('input', { id, name: `user-input-${name}`, type: 'checkbox' }),
    read: (input) => ((input as HTMLInputElement).checked ? 'true' : 'false'),
    write: (input, value) => { (input as HTMLInputElement).checked = value === 'true'; },
  },
};

// Async inputs tell the server about a change once the value has rested this long (`update-symbol`).
const ASYNC_DEBOUNCE_MS = 500;
let inputCount = 0;

// An <input> the story placed (detached): its value lives in the client's userInputs (sent with every reply as
// user-input-<name>); an async one also sends `update-symbol` after the value has rested.
export function renderInput(ctx: Ctx, data: DetachedElementResponse): Node | null {
  const inputType = data['input-type'] ?? 'text';
  const type = INPUT_TYPES[inputType];
  if (!type) {
    console.warn(`[magid] Unknown input-type: ${inputType}`);
    return null;
  }
  const { magid } = ctx;
  const id = `magid-input-${++inputCount}`;
  const name = data['input-name'] ?? '';
  const isAsync = (data['input-async'] ?? '').toLowerCase() === 'true';

  const input = type.create(id, name);
  setStyle(input, data.css ? parseMagidCss(data.css) : undefined);
  watchImpliedClasses(ctx, data.class, (classes) => { input.className = ['magid-input-element', classes].filter(Boolean).join(' '); });
  input.addEventListener(inputType === 'checkbox' ? 'change' : 'input', () => magid.client.setUserInput(name, type.read(input)));

  let debounced = magid.store.get().userInputs[name] ?? '';
  let cancelDebounce: (() => void) | undefined;
  let first = true;
  watch(ctx, (s) => s.userInputs[name] ?? '', (value) => {
    type.write(input, value);
    if (first) { first = false; return; }
    cancelDebounce?.();
    cancelDebounce = ctx.scope.timeout(() => {
      if (value === debounced) return;
      debounced = value;
      if (isAsync && value) void magid.send('update-symbol');
    }, ASYNC_DEBOUNCE_MS);
  });

  return h('span', { class: 'magid-input-wrapper' },
    data['input-label'] ? h('label', { htmlFor: id }, data['input-label']) : null,
    input,
  );
}
