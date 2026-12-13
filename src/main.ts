import './styles/app-page.css';
import { mountMagid } from './mount';
import { serverFromLink, type MagidMountOptions } from './options';
import { applyTheme, followSystemTheme } from './ui/theme';

// The theme: index.html sets it before the first paint; from here on "system" follows the OS live.
applyTheme();
followSystemTheme();

// The full app: Magid owns the page. Embedding pages use the embed build's mountMagid instead (src/index.ts).
// Reads config.json beside the page (written by `magid package`) to apply the operator's scroll settings.
async function start(): Promise<void> {
  const baseUrl = serverFromLink(location.href);
  const options: MagidMountOptions = { mode: 'app', baseUrl };

  try {
    const response = await fetch('config.json', { cache: 'no-store' });
    if (response.ok && !(response.headers.get('Content-Type') ?? '').includes('text/html')) {
      const config = await response.json() as Record<string, unknown>;
      const serverFreedom = config['client-servers-freedom'];
      const storyFreedom = config['client-story-freedom'];
      const controls = config['client-controls'];

      if (serverFreedom === 'bound') {
        options.serverFreedom = 'bound';
        const server = config['client-server'];
        if (typeof server === 'string' && server.trim()) {
          try { options.baseUrl = new URL(server.trim(), location.href).toString().replace(/\/+$/, ''); } catch { /* skip */ }
        }
        options.clientConfig = { ...options.clientConfig, showEndSessionButton: false, showConnectButton: false };
      }

      if (storyFreedom === 'bound' || controls === 'story-only') {
        options.chrome = 'story';
        if (storyFreedom === 'bound') {
          const story = config['client-story'];
          if (typeof story === 'string' && story.trim()) options.story = story.trim();
        }
      }
    }
  } catch { /* no config.json — use defaults */ }

  mountMagid(document.getElementById('root')!, options);
}

void start();
