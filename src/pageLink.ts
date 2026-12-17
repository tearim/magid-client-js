import type { MenusSetting } from './options';
import type { ThemePref } from './ui/theme';

// What a shared link asks of the full app:
//
//   https://host/?story=aliasworld/alia.xml&menus=none&theme=dark&server=/magid
//
// - server: the server, absolute or relative to the page (`magidServer`, its earlier name, works too)
// - story: the story to start at once, by its id in the server's story list
// - menus: none (the story alone), minimize (reading mode), full (the header), always (the header, not collapsible)
// - theme: light, dark or default (the system's), for this visit only
//
// A link only asks: config.json's freedoms (startApp.ts, the store) and the server decide. A value that isn't one of
// these is left out, as if the link didn't have it.
export interface PageLink {
  server?: string;
  story?: string;
  menus?: 'none' | MenusSetting;
  theme?: ThemePref;
}

const MENUS: readonly string[] = ['none', 'minimize', 'full', 'always'];
const THEMES: Record<string, ThemePref> = { light: 'light', dark: 'dark', default: 'system', system: 'system' };

export function parsePageLink(href: string): PageLink {
  const { searchParams } = new URL(href);
  const value = (name: string) => searchParams.get(name)?.trim() || undefined;
  const link: PageLink = {};

  const server = serverFromLink(href);
  if (server) link.server = server;
  const story = value('story')?.replace(/^\/+/, '');
  if (story) link.story = story;
  const menus = value('menus')?.toLowerCase();
  if (menus && MENUS.includes(menus)) link.menus = menus as PageLink['menus'];
  const theme = value('theme')?.toLowerCase();
  if (theme && Object.hasOwn(THEMES, theme)) link.theme = THEMES[theme];
  return link;
}

// The server a link names, absolute or relative to the page (`/magid` → the page's own origin + /magid, e.g. through
// the dev server's proxy). Undefined when the link names none or names no valid URL.
export function serverFromLink(href: string): string | undefined {
  const page = new URL(href);
  const server = page.searchParams.get('server')?.trim() || page.searchParams.get('magidServer')?.trim();
  if (!server) return undefined;
  try {
    return new URL(server, page).toString().replace(/\/+$/, '');
  } catch {
    return undefined;
  }
}
