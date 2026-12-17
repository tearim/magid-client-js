import type { Freedom, MagidMountOptions } from './options';

export type { Freedom } from './options';

// The client's runtime configuration: `config.json` beside index.html, read at start (Magid
// development-docs/PACKAGING-PLAN.md, D1). `magid package` writes it from a scroll, in the scroll's words; one
// released build serves every freedom. Without the file the app is today's: the player chooses servers and stories.
//
//   {
//     "client-servers-freedom": "closed",         // open (default), closed or bound
//     "client-servers": ["/magid", "https://b.example/magid"],   // with closed: the pool, absolute or relative
//     "client-server": "/magid",                  // with bound: the one server, absolute or relative to the page;
//                                                 // with open: the server to start on while the player has none saved
//     "client-story-freedom": "closed",           // open (default), closed or bound; bound needs a bound server
//     "client-stories": ["oasis/oasis.xml"],      // with closed: the stories the player may begin
//     "client-story": "versicherung-story/integria-versicherung.xml"   // with bound, optional: else the server's default
//     "client-controls": "story-only"             // full (default), or story-only: the story without header or Options
//   }
//
// Servers: open, the player sets any (the Options); closed, the welcome page offers the pool and nothing else; bound,
// one server, no server to choose. Stories: open, the lobby offers what the server lists; closed, only the pool;
// bound (on a bound server), only the story: no welcome page, lobby, header, End session or Options.

export const RUNTIME_CONFIG_FILE = 'config.json';

const FREEDOMS: readonly Freedom[] = ['open', 'closed', 'bound'];

export type RuntimeConfigResult =
  // No config.json: today's client.
  | { kind: 'none' }
  // Mount options the configuration decides; they win over the page link's.
  | { kind: 'config'; options: MagidMountOptions }
  // A config.json the client can't follow: shown instead of the app, so a wrong package is seen at once.
  | { kind: 'error'; message: string };

function freedomOf(raw: Record<string, unknown>, key: string): Freedom | string {
  const value = raw[key];
  if (value === undefined || value === null || value === '') return 'open';
  if (typeof value === 'string' && (FREEDOMS as readonly string[]).includes(value.trim().toLowerCase())) {
    return value.trim().toLowerCase() as Freedom;
  }
  return `${key}: "${String(value)}" is not a freedom (open, closed or bound)`;
}

function isFreedom(value: Freedom | string): value is Freedom {
  return (FREEDOMS as readonly string[]).includes(value);
}

// A server address resolved against the page, without a trailing slash; undefined when it is no address.
function address(value: string, pageHref: string): string | undefined {
  try {
    return new URL(value.trim(), pageHref).toString().replace(/\/+$/, '');
  } catch {
    return undefined;
  }
}

// A list of non-blank strings, trimmed; a message when it is anything else.
function names(raw: Record<string, unknown>, key: string, what: string): string[] | string {
  const value = raw[key];
  if (!Array.isArray(value) || value.length === 0) return `${key} must list ${what}`;
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim()) return `${key} must list ${what}: "${String(item)}" is not one`;
    result.push(item.trim());
  }
  return result;
}

// Turns the parsed config.json into mount options. `pageHref` resolves a relative server address.
export function parseRuntimeConfig(raw: unknown, pageHref: string): RuntimeConfigResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { kind: 'error', message: `${RUNTIME_CONFIG_FILE} must hold a JSON object` };
  }
  const config = raw as Record<string, unknown>;
  const serversFreedom = freedomOf(config, 'client-servers-freedom');
  const storyFreedom = freedomOf(config, 'client-story-freedom');
  if (!isFreedom(serversFreedom)) return { kind: 'error', message: serversFreedom };
  if (!isFreedom(storyFreedom)) return { kind: 'error', message: storyFreedom };

  const controls = String(config['client-controls'] ?? '').trim().toLowerCase() || 'full';
  if (controls !== 'full' && controls !== 'story-only') {
    return { kind: 'error', message: `client-controls: "${String(config['client-controls'])}" is neither full nor story-only` };
  }
  const server = config['client-server'];
  const serverNamed = server !== undefined && server !== null && server !== '';

  if (serversFreedom === 'open' && storyFreedom === 'open' && controls === 'full' && !serverNamed) return { kind: 'none' };

  if (storyFreedom === 'bound' && serversFreedom !== 'bound') {
    return { kind: 'error', message: 'client-story-freedom "bound" needs client-servers-freedom "bound": one story from one server' };
  }

  const options: MagidMountOptions = { serverFreedom: serversFreedom };
  if (serversFreedom === 'bound') {
    if (typeof server !== 'string' || !server.trim()) {
      return { kind: 'error', message: 'client-servers-freedom "bound" needs client-server: the one server' };
    }
    const baseUrl = address(server, pageHref);
    if (!baseUrl) return { kind: 'error', message: `client-server: "${server}" is not an address` };
    options.baseUrl = baseUrl;
  } else if (serversFreedom === 'closed') {
    const pool = names(config, 'client-servers', 'the servers of client-servers-freedom "closed"');
    if (typeof pool === 'string') return { kind: 'error', message: pool };
    const servers: string[] = [];
    for (const server of pool) {
      const resolved = address(server, pageHref);
      if (!resolved) return { kind: 'error', message: `client-servers: "${server}" is not an address` };
      servers.push(resolved);
    }
    options.servers = servers;
  } else if (serverNamed) {
    const resolved = typeof server === 'string' ? address(server, pageHref) : undefined;
    if (!resolved) return { kind: 'error', message: `client-server: "${String(server)}" is not an address` };
    options.defaultServer = resolved;
  }

  if (storyFreedom === 'bound') {
    const story = config['client-story'];
    if (story !== undefined && (typeof story !== 'string' || !story.trim())) {
      return { kind: 'error', message: 'client-story must name a story (its id on the server), or be left out' };
    }
    options.story = typeof story === 'string' ? story.trim() : undefined;
    options.storyBound = true;
    options.chrome = 'story';
  } else if (storyFreedom === 'closed') {
    const stories = names(config, 'client-stories', 'the stories of client-story-freedom "closed"');
    if (typeof stories === 'string') return { kind: 'error', message: stories };
    options.stories = stories;
  }
  if (controls === 'story-only') options.chrome = 'story';
  return { kind: 'config', options };
}

// Reads config.json next to the page. A missing file (or one that can't be fetched) is no configuration, and so is an
// HTML page in its place: a dev server or a single-page fallback (Caddy's try_files) answers a missing file with
// index.html. A file that is there but isn't valid JSON is an error.
export async function loadRuntimeConfig(fetchImpl: typeof fetch, pageHref: string): Promise<RuntimeConfigResult> {
  let response: Response;
  try {
    response = await fetchImpl(new URL(RUNTIME_CONFIG_FILE, pageHref).toString(), { cache: 'no-store' });
  } catch {
    return { kind: 'none' };
  }
  if (!response.ok) return { kind: 'none' };
  if ((response.headers.get('Content-Type') ?? '').includes('text/html')) return { kind: 'none' };
  let raw: unknown;
  try {
    raw = JSON.parse(await response.text());
  } catch {
    return { kind: 'error', message: `${RUNTIME_CONFIG_FILE} is not valid JSON` };
  }
  return parseRuntimeConfig(raw, pageHref);
}
