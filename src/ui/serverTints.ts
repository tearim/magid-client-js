/**
 * A category hue (0–5, magid-ui-kit.md's six category colours) for each remembered server: stable per address, so a
 * server keeps its colour between visits, and different from the others shown with it (up to six; from the seventh
 * on, hues repeat, never next to their own).
 *
 * @author Mark-Marion Gondelman (Orchestration)
 * @author Code: Claude Code (agentic implementation)
 */
export function serverTints(urls: string[]): number[] {
  const tints: number[] = [];
  let used = new Set<number>();
  for (const url of urls) {
    if (used.size === 6) used = new Set([tints[tints.length - 1]]);
    let tint = hash(url) % 6;
    while (used.has(tint)) tint = (tint + 1) % 6;
    used.add(tint);
    tints.push(tint);
  }
  return tints;
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) >>> 0;
  return h;
}
