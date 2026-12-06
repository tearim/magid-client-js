import './styles/app-page.css';
// the Magid visual language's fonts, self-hosted (magid-ui-kit.md §2). Page-level: @font-face doesn't work from inside
// a shadow root, so an embedded Magid falls back to the system fonts unless its page loads them.
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import { mountMagid } from './mount';
import { applyTheme, followSystemTheme } from './ui/theme';

// The theme: index.html sets it before the first paint; from here on "system" follows the OS live.
applyTheme();
followSystemTheme();

// The full app: Magid owns the page. Embedding pages use the embed build's mountMagid instead (src/index.ts).
mountMagid(document.getElementById('root')!, { mode: 'app' });
