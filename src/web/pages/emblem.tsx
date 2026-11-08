import type { RankEmblem } from "../../reference/types.ts";

const NEUTRAL = "#8a9099";
const MAX_DOTS = 12;
/** Above this relative luminance a disc is light, so its dots are dark. */
const LIGHT_DISC = 0.35;

/** WCAG relative luminance of a `#rrggbb` colour, from 0 (black) to 1 (white). */
function luminance(color: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Dots from the emblem, else from the number ending the rank name, else none. */
export function dotCount(rank: string, emblem: RankEmblem | undefined): number {
  if (emblem?.dots != null) return emblem.dots;
  const trailing = /(\d+)$/.exec(rank)?.[1];
  return trailing === undefined ? 0 : Math.min(Number(trailing), MAX_DOTS);
}

/** Up to 3 dots sit in an arc at the top; more make a full ring. */
function dotPositions(count: number): { x: number; y: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const degrees =
      count > 3 ? -90 + (i * 360) / count : -90 + (i - (count - 1) / 2) * 28;
    const radians = (degrees * Math.PI) / 180;
    return {
      x: Math.round((32 + 25.5 * Math.cos(radians)) * 10) / 10,
      y: Math.round((32 + 25.5 * Math.sin(radians)) * 10) / 10,
    };
  });
}

/** A weight-plate disc: the colour of the rank and one dot per division. */
export function Emblem({
  rank,
  emblem,
  size,
}: {
  rank: string;
  emblem: RankEmblem | undefined;
  size: number;
}) {
  const color = emblem?.color ?? NEUTRAL;
  const dotColor = luminance(color) > LIGHT_DISC ? "#1b1d20" : "#ffffff";
  return (
    <svg
      class="emblem"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="30" fill={color} />
      <circle
        cx="32"
        cy="32"
        r="29"
        fill="none"
        stroke="#000"
        stroke-opacity=".25"
        stroke-width="2"
      />
      <circle
        cx="32"
        cy="32"
        r="20"
        fill="none"
        stroke="#000"
        stroke-opacity=".2"
        stroke-width="2"
      />
      <circle cx="32" cy="32" r="10" fill="#000" fill-opacity=".2" />
      <circle cx="32" cy="32" r="5" style="fill:var(--surface)" />
      {dotPositions(dotCount(rank, emblem)).map((dot) => (
        <circle
          class="dot"
          cx={dot.x}
          cy={dot.y}
          r="2.8"
          fill={dotColor}
          fill-opacity=".9"
        />
      ))}
    </svg>
  );
}
