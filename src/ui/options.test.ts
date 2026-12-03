import { describe, it, expect, afterEach } from 'vitest';
import { renderOptionsDialog } from './options';
import { testCtx } from '../test/helpers';
import appPackage from '../../package.json';
// not in client-core's exports map: read from node_modules
import corePackage from '../../node_modules/@magiden/client-core/package.json';

describe('options dialog: versions', () => {
  let ctx: ReturnType<typeof testCtx>;

  afterEach(() => ctx.dispose());

  it('shows the client’s version and the client core’s it runs on', () => {
    ctx = testCtx();
    const dialog = renderOptionsDialog(ctx, {
      onBaseUrlChange: () => {}, onClose: () => {}, onMessage: () => {}, onOpenStats: () => {}, focusOnUrl: false,
    });

    expect(dialog.textContent).toContain(`Magid JS client ${appPackage.version} · client core ${corePackage.version}`);
  });
});
