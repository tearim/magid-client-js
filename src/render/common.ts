import { applyImpliedClasses } from '@magiden/client-core';
import type { MagidInstance, MagidState } from '../instance';
import type { Scope } from '../scope';

// What every renderer gets: the instance it belongs to and the scope its timers and subscriptions live in. Within a
// scene also the scene's memory (what outlives a redraw of an element: the fields), and `settled` when the element is
// drawn again by an update of the scene, so it shows at once instead of being typed out anew.
export interface Ctx {
  magid: MagidInstance;
  scope: Scope;
  scene?: SceneMemory;
  settled?: boolean;
}

export function childCtx(ctx: Ctx): Ctx {
  return { ...ctx, scope: ctx.scope.child() };
}

// What a scene keeps while its elements are drawn again: each value is made once, in the scene's own scope.
export interface SceneMemory {
  keep<T>(key: string, create: (sceneCtx: Ctx) => T): T;
}

export function sceneMemory(sceneCtx: Ctx): SceneMemory {
  const kept = new Map<string, unknown>();
  const memory: SceneMemory = {
    keep<T>(key: string, create: (ctx: Ctx) => T): T {
      if (!kept.has(key)) kept.set(key, create({ magid: sceneCtx.magid, scope: sceneCtx.scope.child(), scene: memory }));
      return kept.get(key) as T;
    },
  };
  return memory;
}

// Calls `onChange` now and whenever the selected state changes, for as long as `scope` lives. An exception in it goes
// to the scope's error handler (Scope.run), so it can't stop the store from telling the others.
export function watch<T>(ctx: Ctx, selector: (s: MagidState) => T, onChange: (value: T) => void): void {
  const { scope } = ctx;
  scope.add(ctx.magid.store.select(selector, (value) => { if (scope.alive) scope.run(() => onChange(value)); }));
}

// Calls `onChange` now and whenever any of the selected values changes (once per change).
export function watchAll(ctx: Ctx, selectors: ((s: MagidState) => unknown)[], onChange: () => void): void {
  const { scope } = ctx;
  const guarded = () => { if (scope.alive) scope.run(onChange); };
  for (const selector of selectors) scope.add(ctx.magid.store.select(selector, guarded, false));
  guarded();
}

// className plus the classes implied by the server's `implied-classes-of:` vars; follows var changes.
export function watchImpliedClasses(ctx: Ctx, className: string | undefined, onChange: (classes: string | undefined) => void): void {
  watch(ctx, (s) => s.envVars, (envVars) => onChange(applyImpliedClasses(className, envVars)));
}

export function deferMsOf(defer: string | undefined): number {
  const ms = defer ? parseInt(defer, 10) : 0;
  return Number.isFinite(ms) ? ms : 0;
}

// `width="200"` means pixels, as in HTML; anything else (`50%`, `12em`) is a CSS length already.
export function cssLength(value: string): string {
  return /^\d+(\.\d+)?$/.test(value.trim()) ? `${value.trim()}px` : value;
}
