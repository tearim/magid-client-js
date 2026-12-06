import newsreader from '@fontsource-variable/newsreader/opsz.css?inline';
import newsreaderItalic from '@fontsource-variable/newsreader/opsz-italic.css?inline';
import geist from '@fontsource-variable/geist/index.css?inline';
import geistMono from '@fontsource-variable/geist-mono/index.css?inline';

const FONTS_ATTR = 'data-magid-fonts';

/**
 * Declares the Magid fonts (magid-ui-kit.md §2: Newsreader, Geist, Geist Mono, self-hosted, all subsets) on the page,
 * once. Page level on purpose: an @font-face rule inside a shadow root is ignored, but fonts the page declares apply
 * inside it, so an embedded Magid gets its fonts too. The rule only declares the families; it styles nothing of the
 * host page, so it stays after an unmount (another instance may use it).
 *
 * @author Mark-Marion Gondelman (Orchestration)
 * @author Code: Claude Code (agentic implementation)
 */
export function addMagidFonts(doc: Document = document): void {
  if (doc.head.querySelector(`style[${FONTS_ATTR}]`)) return;
  const style = doc.createElement('style');
  style.setAttribute(FONTS_ATTR, '');
  style.textContent = [newsreader, newsreaderItalic, geist, geistMono].join('\n');
  doc.head.appendChild(style);
}
