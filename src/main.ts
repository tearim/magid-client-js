import './styles/app-page.css';
import { mountMagid } from './mount';
import { serverFromLink } from './options';
import { applyTheme, followSystemTheme } from './ui/theme';

// The theme: index.html sets it before the first paint; from here on "system" follows the OS live.
applyTheme();
followSystemTheme();

// The full app: Magid owns the page. Embedding pages use the embed build's mountMagid instead (src/index.ts).
// A shared link may name the server (?magidServer=/magid), so whoever opens it needn't set it in the options.
mountMagid(document.getElementById('root')!, { mode: 'app', baseUrl: serverFromLink(location.href) });
