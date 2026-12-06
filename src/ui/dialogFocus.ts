import type { Scope } from '../scope';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A modal dialog's keyboard rules (magid-ui-kit.md §5.11), as magid-client-rct's useDialogFocus: once the dialog is in
 * the document, focus moves into it (unless something in it has focus already); Tab and Shift+Tab stay inside; Esc
 * calls `onClose`; when the scope ends, focus goes back to the element that had it before (the opener). Call it while
 * building the dialog; the focus moves on the next task, after the dialog is attached.
 *
 * @author Mark-Marion Gondelman (Orchestration)
 * @author Code: Claude Code (agentic implementation)
 */
export function dialogFocus(scope: Scope, dialog: HTMLElement, onClose: () => void): void {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const root = (): Document | ShadowRoot => dialog.getRootNode() as Document | ShadowRoot;
  const active = () => root().activeElement;

  scope.timeout(() => {
    if (!dialog.contains(active())) (dialog.querySelector<HTMLElement>(FOCUSABLE) ?? dialog).focus();
  }, 0);

  scope.listen(document, 'keydown', (event) => {
    const e = event as KeyboardEvent;
    if (!dialog.isConnected) return;
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (e.key !== 'Tab') return;
    const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.closest('[hidden]'));
    if (items.length === 0) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && active() === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active() === last) { e.preventDefault(); first.focus(); }
  });

  scope.add(() => { if (opener?.isConnected) opener.focus(); });
}
