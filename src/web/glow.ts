import { SURFACE } from "./style.ts";

/**
 * How different the centre of a rank glow looks from its card, as an OKLab distance (ΔEOK, CSS Color 4).
 * Measured on Bronze (#a8693a) at a 33% mix on the light card and a 40% mix on the dark card, the
 * strengths picked by eye. Every rank colour then gets the mix that reaches the same distance.
 */
export const GLOW_TARGET = { light: 0.1331, dark: 0.1588 } as const;

type Rgb = readonly [number, number, number];
type Lab = readonly [number, number, number];

/** sRGB channels from 0 to 1 of a `#rrggbb` colour. */
function rgb(color: string): Rgb {
  const channel = (start: number) =>
    parseInt(color.slice(start, start + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
}

const linear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

/** OKLab coordinates of an sRGB colour, with the matrices of Ottosson (2020) as adopted by CSS Color 4. */
function oklab([red, green, blue]: Rgb): Lab {
  const r = linear(red);
  const g = linear(green);
  const b = linear(blue);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** OKLab distance between the card and the glow centre, the colour at `mix` over the card in sRGB. */
function distance(color: Rgb, surface: Rgb, mix: number): number {
  const over = (i: 0 | 1 | 2) => mix * color[i] + (1 - mix) * surface[i];
  const centre = oklab([over(0), over(1), over(2)]);
  const card = oklab(surface);
  return Math.hypot(
    centre[0] - card[0],
    centre[1] - card[1],
    centre[2] - card[2],
  );
}

/**
 * The whole percentage of `color` that the glow mixes over `surface` so that its centre sits `target`
 * away from the card. The distance grows with the mix, so a bisection finds it; 100 when out of reach.
 */
export function glowMix(
  color: string,
  surface: string,
  target: number,
): number {
  const c = rgb(color);
  const s = rgb(surface);
  if (distance(c, s, 1) <= target) return 100;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2;
    if (distance(c, s, middle) < target) low = middle;
    else high = middle;
  }
  return Math.round(high * 100);
}

/** The light and dark glow percentages of a rank colour. */
export const glowMixes = (color: string) => ({
  light: glowMix(color, SURFACE.light, GLOW_TARGET.light),
  dark: glowMix(color, SURFACE.dark, GLOW_TARGET.dark),
});
