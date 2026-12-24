import type { ParsedElement } from '@magiden/client-core';
import { h, replaceChildren } from '../dom/h';
import { childCtx, deferMsOf, sceneMemory, watch, type Ctx } from './common';
import { renderCommandButton } from './command';
import { renderImageElement } from './image';
import { renderMenu } from './menu';
import { renderNarration } from './narration';
import { renderVisual } from './visual';

interface Callbacks {
  onVisualComplete?: () => void;
  onNarrationComplete?: () => void;
}

export function renderElement(ctx: Ctx, el: ParsedElement, callbacks: Callbacks = {}): Node | null {
  switch (el.type) {
    case 'menu':      return renderMenu(ctx, el.data);
    case 'narration': return renderNarration(ctx, el.data, callbacks.onNarrationComplete);
    case 'image':     return renderImageElement(ctx, el.data, callbacks.onNarrationComplete);
    case 'command':   return renderCommandButton(ctx, el.data);
    case 'visual':    return renderVisual(ctx, el.data, callbacks.onVisualComplete);
    case 'responses': return renderResponses(ctx, el.elements).node;
    case 'detached':  return null; // spliced into a narration or menu by the core; nothing to render standalone
    default:          return null;
  }
}

// One scene, as the React client's MagidRoot renders it (ui/app.ts builds it once per scene, keyed by the core's
// sceneSerial). An update of the scene (an async input's: new elements, the same scene) draws again only the elements
// that changed (the core keeps the others the same objects), shown at once, with the fields and the focus they had.
// While a command runs, the pane stays (client-core keeps `elements` until the answer: no blank pane between scenes)
// and is marked pending; its buttons are disabled meanwhile (command.ts).
export function renderMagidRoot(ctx: Ctx, elements: ParsedElement[]): HTMLElement {
  const pane = h('div', { class: 'magid-response-pane mg-root-responsePane' });
  watch(ctx, (s) => s.isLoading, (isLoading) => {
    pane.classList.toggle('magid-pending', isLoading);
    if (isLoading) pane.setAttribute('aria-busy', 'true'); else pane.removeAttribute('aria-busy');
  });
  const sceneCtx: Ctx = { ...ctx, scene: sceneMemory(ctx) };
  let shown = elements;
  let content = childCtx(sceneCtx);
  let sequence = renderSequence(content, pane, elements, false);
  watch(ctx, (s) => s.elements, (next) => {
    if (next === shown || next.length === 0) return;
    shown = next;
    keepingFocus(pane, () => {
      if (sequence.update(next)) return;
      // the scene's shape changed (other elements, another order): drawn again whole, still as this scene
      content.scope.dispose();
      replaceChildren(pane);
      content = childCtx({ ...sceneCtx, settled: true });
      sequence = renderSequence(content, pane, next, false);
    });
  });
  return pane;
}

// Runs `change`; a field inside `pane` that had the focus gets it back, with its cursor, when it is still there.
function keepingFocus(pane: HTMLElement, change: () => void): void {
  const root = pane.getRootNode() as Document | ShadowRoot;
  const active = root.activeElement;
  const field = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement ? active : null;
  const focused = field && pane.contains(field) ? field : null;
  let selection: [number | null, number | null] = [null, null];
  try { if (focused) selection = [focused.selectionStart, focused.selectionEnd]; } catch { /* no selection: number */ }
  change();
  if (!focused || !focused.isConnected || root.activeElement === focused) return;
  focused.focus({ preventScroll: true });
  try {
    if (selection[0] !== null && selection[1] !== null) focused.setSelectionRange(selection[0], selection[1]);
  } catch { /* the field's type has no selection */ }
}

interface Sequence {
  // Shows `next`, an update of the elements: false when it can't in place (other elements, another order).
  update(next: ParsedElement[]): boolean;
}

// A `responses` batch (ResponsesContainer): also waits for blocking visuals.
function renderResponses(ctx: Ctx, elements: ParsedElement[]): { node: Node; sequence: Sequence } {
  const fragment = document.createDocumentFragment();
  const sequence = renderSequence(ctx, fragment, elements, true);
  return { node: fragment, sequence };
}

// Standalone images take their turn among the narrations.
function isQueued(el: ParsedElement): el is Extract<ParsedElement, { type: 'narration' | 'image' }> {
  return el.type === 'narration' || el.type === 'image';
}

function isBlockingVisual(el: ParsedElement): boolean {
  return el.type === 'visual' && el.data['transition-blocking'] === 'true';
}

// Where an element takes its turn: queued (narrations and images without a `defer`), blocking, or neither.
function turnOf(el: ParsedElement): string {
  return `${el.type}:${isQueued(el) && deferMsOf(el.data.defer) === 0}:${isBlockingVisual(el)}`;
}

// Renders `elements` in order into `parent`:
// - narrations and standalone images without a `defer` one after another, each when the previous one has completed;
// - with `gate`, nothing after a blocking visual until it has completed;
// - everything else at once.
// Each element lies between two markers, so that an update can draw it again in its place.
function renderSequence(ctx: Ctx, parent: Node, initial: ParsedElement[], gate: boolean): Sequence {
  const elements = [...initial];
  const slots = elements.map(() => [parent.appendChild(document.createComment('')), parent.appendChild(document.createComment(''))]);
  const drawn: ({ ctx: Ctx; inner?: Sequence } | undefined)[] = elements.map(() => undefined);
  const completed = new Set<number>();
  const queuePosition = new Map<number, number>();
  elements.forEach((el, i) => {
    if (isQueued(el) && deferMsOf(el.data.defer) === 0) queuePosition.set(i, queuePosition.size);
  });

  const nextUnlock = (from: number) => {
    const blocker = elements.findIndex((el, i) => i >= from && isBlockingVisual(el));
    return blocker === -1 ? elements.length : blocker + 1;
  };
  let unlocked = gate ? nextUnlock(0) : elements.length;
  let visibleQueued = 1;

  // An element completes once, also when an update has drawn it again.
  const complete = (i: number, then: () => void) => () => {
    if (completed.has(i)) return;
    completed.add(i);
    then();
    update();
  };
  const draw = (i: number, elCtx: Ctx) => {
    const el = elements[i];
    const position = queuePosition.get(i);
    let node: Node | null;
    let inner: Sequence | undefined;
    if (el.type === 'responses') ({ node, sequence: inner } = renderResponses(elCtx, el.elements));
    else node = renderElement(elCtx, el, {
      onVisualComplete: gate && isBlockingVisual(el) ? complete(i, () => { unlocked = nextUnlock(unlocked); }) : undefined,
      onNarrationComplete: position !== undefined ? complete(i, () => { visibleQueued++; }) : undefined,
    });
    drawn[i] = { ctx: elCtx, inner };
    const [, end] = slots[i];
    if (node) end.parentNode?.insertBefore(node, end);
  };
  const update = () => {
    if (!ctx.scope.alive) return;
    elements.forEach((_, i) => {
      if (drawn[i] || i >= unlocked) return;
      const position = queuePosition.get(i);
      if (position !== undefined && position >= visibleQueued) return;
      draw(i, childCtx(ctx));
    });
  };
  update();

  return {
    update(next) {
      if (next.length !== elements.length || next.some((el, i) => turnOf(el) !== turnOf(elements[i]))) return false;
      next.forEach((el, i) => {
        if (el === elements[i]) return;
        const was = drawn[i];
        elements[i] = el;
        if (!was) return;  // not on screen yet: shown when its turn comes
        if (was.inner && el.type === 'responses' && was.inner.update(el.elements)) return;
        was.ctx.scope.dispose();
        const [start, end] = slots[i];
        while (start.nextSibling && start.nextSibling !== end) start.nextSibling.remove();
        draw(i, childCtx({ ...ctx, settled: true }));
      });
      return true;
    },
  };
}
