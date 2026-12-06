/*
 * The mem-cat (magid-ui-kit.md §8), as magid-client-rct's MagidLogo: a Phoenician mem drawn as a cat, inline so it
 * glances on hover and blinks (both in magid-ui.css). The path data is byte-identical to the brief's; don't change it
 * without the owner.
 *
 * @author Mark-Marion Gondelman (Design)
 * @author Code: Claude Code (agentic implementation)
 */

/** The logo: "xml" (default) with the < > brackets, "plain" without. */
export function magidLogo(variant: 'xml' | 'plain' = 'xml', className?: string): SVGSVGElement {
  const plain = variant === 'plain';
  const template = document.createElement('template');
  template.innerHTML = `<svg class="${['mg-logo', className].filter(Boolean).join(' ')}" xmlns="http://www.w3.org/2000/svg"
     viewBox="${plain ? '24 10 106 104' : '6 10 144 104'}" role="img" aria-label="Magid"
     fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M40 20 L54 38 L70 20 L86 38 L100 20 L100 66 C100 94 84 106 50 106"/>
  <g class="mg-logo__blink-a"><g class="mg-logo__blink-b">
    <path stroke-width="3" d="M52 54 Q58 47 64 54 M78 54 Q84 47 90 54"/>
    <path class="mg-logo__pupils" fill="currentColor" stroke="none"
      d="M61 52.9 C63.4 54.5 63.4 57.3 61 58.9 C58.6 57.3 58.6 54.5 61 52.9Z
     M87 52.9 C89.4 54.5 89.4 57.3 87 58.9 C84.6 57.3 84.6 54.5 87 52.9Z"/>
  </g></g>
  <path stroke-width="3" d="M69.5 63.2 C72.5 63.4 75.3 65.2 76 68.2 M83.5 63.6 C79.5 63.2 76.6 65.2 76 68.2 M76 68.2 L76 73.6 M76 73.6 C75.6 77.2 71.8 78.6 68.2 76.6 M76 73.6 C76.6 77.6 81.2 78.8 84 75.6"/>
  <path stroke-width="2.5" d="M27 60 L64 68 M29 75.5 L64 72.5 M88 67.5 L127 60 M88 72 L125 76.5"/>
  ${plain ? '' : '<path d="M24 54 L10 70 L24 86 M130 54 L144 70 L130 86"/>'}
</svg>`;
  return template.content.firstElementChild as SVGSVGElement;
}
