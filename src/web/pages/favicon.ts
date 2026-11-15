import { BRAND_PLATE, Emblem, PlateDefs } from "./emblem.tsx";

/**
 * The header's gold plate as a standalone SVG file. A page gives the rim and the hole
 * their colours from its theme; here the rim takes the light theme's solid grey and the
 * hole is cut out, so the tab shows through it.
 */
export async function faviconSvg(): Promise<string> {
  const style =
    ".plate .rim { fill: none; stroke: #3d424a; stroke-width: 2; } .plate .hole { fill: none; }";
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">',
    `<style>${style}</style>`,
    '<mask id="cut"><rect width="64" height="64" fill="#fff"/><circle cx="32" cy="32" r="5" fill="#000"/></mask>',
    String(await PlateDefs()),
    `<g mask="url(#cut)">${String(await Emblem({ rank: "", emblem: BRAND_PLATE, size: 64 }))}</g>`,
    "</svg>",
  ].join("");
}
