import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { DetachedElementResponse } from '@magiden/client-core';
import { renderDetached } from './detached';
import { testCtx } from '../test/helpers';

function input(fields: Partial<DetachedElementResponse>): DetachedElementResponse {
  return { detached: 'by-anchor', 'element-type': 'input', 'input-name': 'msg', 'input-type': 'text', ...fields };
}

describe('detached <input>', () => {
  let ctx: ReturnType<typeof testCtx>;

  beforeEach(() => {
    ctx = testCtx();
  });

  afterEach(() => ctx.dispose());

  const field = (data: DetachedElementResponse) => {
    ctx.root.appendChild(renderDetached(ctx, data)!);
    return ctx.root.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')!;
  };

  it('renders a text-area as a textarea named for the reply', () => {
    const area = field(input({ 'input-type': 'text-area' }));

    expect([area.tagName, area.name]).toEqual(['TEXTAREA', 'user-input-msg']);
  });

  it('a text-area keeps what the player types in the user inputs', () => {
    const area = field(input({ 'input-type': 'text-area' }));

    area.value = 'line one\nline two';
    area.dispatchEvent(new Event('input'));

    expect(ctx.magid.store.get().userInputs.msg).toBe('line one\nline two');
  });

  it("takes the input's class", () => {
    expect(field(input({ class: 'wide' })).className).toBe('magid-input-element wide');
  });

  it("takes the input's css", () => {
    expect(field(input({ css: 'width: 300px' })).style.width).toBe('300px');
  });
});
