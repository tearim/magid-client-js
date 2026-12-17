import { mountMagid, type MagidHandle } from './mount';
import { normalizeServer, type MagidMountOptions } from './options';
import { parsePageLink } from './pageLink';
import { loadRuntimeConfig } from './runtimeConfig';

// Starts the full app in `root`: reads config.json beside the page (runtimeConfig.ts) and the page's link
// (pageLink.ts), then mounts Magid. What the configuration decides wins over the link: a server-bound client
// can't be sent elsewhere by ?server=, nor a story-bound one to another story. A configuration the client can't follow
// is shown instead of the app. `reloaded`: the page was reloaded, not opened (the link's story is not begun again).
export async function startApp(
  root: HTMLElement,
  pageHref: string,
  fetchImpl: typeof fetch = fetch,
  mount: (element: HTMLElement, options: MagidMountOptions) => MagidHandle = mountMagid,
  reloaded = false,
): Promise<MagidHandle | null> {
  const config = await loadRuntimeConfig(fetchImpl, pageHref);
  if (config.kind === 'error') {
    const message = document.createElement('p');
    message.className = 'magid-config-error';
    message.setAttribute('role', 'alert');
    message.textContent = `Magid can't start: ${config.message}.`;
    root.appendChild(message);
    return null;
  }
  const link = parsePageLink(pageHref);
  const asked: MagidMountOptions = {
    mode: 'app',
    ...(link.story && { linkStory: link.story }),
    ...(link.story && reloaded && { reloaded }),
    ...(link.menus === 'none' ? { chrome: 'story' as const } : link.menus && { menus: link.menus }),
  };
  // A shared link may name the server (?server=/magid), so whoever opens it needn't set it in the options.
  if (config.kind === 'none') return mount(root, { ...asked, baseUrl: link.server });

  const options = config.options;
  if (options.storyBound) {
    delete asked.linkStory;
    delete asked.reloaded;
  }
  // With open servers the link may name any, with a closed pool one of its own, with a bound server none.
  const serverTaken = link.server && (options.serverFreedom === 'open' || (options.serverFreedom === 'closed'
    && options.servers?.some((server) => normalizeServer(server) === normalizeServer(link.server!))));
  return mount(root, { ...asked, ...options, ...(serverTaken ? { baseUrl: link.server } : {}) });
}
