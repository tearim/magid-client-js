import './styles/app-page.css';
import { mountMagid } from './mount';
import { applyTheme, followSystemTheme } from './ui/theme';

// The theme: index.html sets it before the first paint; from here on "system" follows the OS live.
applyTheme();
followSystemTheme();

// The full app: Magid owns the page. Embedding pages use the embed build's mountMagid instead (src/index.ts).
mountMagid(document.getElementById('root')!, { mode: 'app' });
