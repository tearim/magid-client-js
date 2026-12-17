import './styles/app-page.css';
import { startApp } from './startApp';
import { parsePageLink } from './pageLink';
import { followSystemTheme, setVisitTheme } from './ui/theme';

// The theme (the link's ?theme= for this visit, else the stored one): index.html sets it before the first paint;
// from here on "system" follows the OS live, Options open or not.
setVisitTheme(parsePageLink(location.href).theme ?? null);
followSystemTheme();

// The full app: Magid owns the page. Embedding pages use the embed build's mountMagid instead (src/index.ts).
// config.json beside the page, if there is one, decides the servers and stories (startApp.ts).
const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
void startApp(document.getElementById('root')!, location.href, undefined, undefined, navigation?.type === 'reload');
