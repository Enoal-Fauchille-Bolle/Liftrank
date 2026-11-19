import type { RankEmblem } from "../../reference/types.ts";
import { glowMixes } from "../glow.ts";

export const NEUTRAL = "#8a9099";

/** The app's mark: a gold plate, fixed, so it does not follow the rank scale. */
export const BRAND_PLATE: RankEmblem = {
  color: "#d4a017",
  dots: 3,
  family: null,
};
const MAX_DOTS = 12;
/** Above this relative luminance a disc is light, so its dots are dark. */
const LIGHT_DISC = 0.35;
/** The `id` of the light-and-shade gradient that `PlateDefs` declares once per page. */
const SHEEN_ID = "sheen";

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

/** The colour of a rank, or grey when the scale file gives none. */
export const rankColor = (emblem: RankEmblem | undefined) =>
  emblem?.color ?? NEUTRAL;

/** The inline style of a card with a glow: its rank colour and the glow strength in each theme. */
export function rankStyle(emblem: RankEmblem | undefined): string {
  const color = rankColor(emblem);
  const mix = glowMixes(color);
  return `--rank:${color};--glow-l:${String(mix.light)};--glow-d:${String(mix.dark)}`;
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

/** The gradient every plate shares, declared once at the top of the page. */
export function PlateDefs() {
  return (
    <svg class="defs" width="0" height="0" aria-hidden="true">
      <defs>
        <radialGradient id={SHEEN_ID} cx="35%" cy="28%" r="75%">
          <stop offset="0" stop-color="#fff" stop-opacity=".38" />
          <stop offset=".55" stop-color="#fff" stop-opacity="0" />
          <stop offset="1" stop-color="#000" stop-opacity=".18" />
        </radialGradient>
      </defs>
    </svg>
  );
}

/**
 * A weight-plate disc: the colour of the rank and one dot per division. The rim stays
 * neutral, because pale colours such as silver fall below 3:1 against a light page.
 */
export function Emblem({
  rank,
  emblem,
  size,
  big = false,
}: {
  rank: string;
  emblem: RankEmblem | undefined;
  size: number;
  big?: boolean;
}) {
  const color = rankColor(emblem);
  const dotColor = luminance(color) > LIGHT_DISC ? "#1b1d20" : "#ffffff";
  return (
    <svg
      class={big ? "plate big" : "plate"}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="30" fill={color} />
      <circle cx="32" cy="32" r="30" fill={`url(#${SHEEN_ID})`} />
      <circle class="rim" cx="32" cy="32" r="29" />
      <circle
        cx="32"
        cy="32"
        r="20"
        fill="none"
        stroke="#000"
        stroke-opacity=".22"
        stroke-width="2"
      />
      <circle cx="32" cy="32" r="10" fill="#000" fill-opacity=".22" />
      <circle class="hole" cx="32" cy="32" r="5" />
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

/** A rank not reached yet: a dashed grey plate with a padlock, whatever its colour. */
export function LockedPlate({ size }: { size: number }) {
  return (
    <svg
      class="plate locked"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <circle class="locked-face" cx="32" cy="32" r="30" />
      <circle class="locked-ring" cx="32" cy="32" r="20" />
      <rect class="lock" x="24.5" y="30" width="15" height="12" rx="2" />
      <path class="shackle" d="M27.5 30v-4a4.5 4.5 0 0 1 9 0v4" />
    </svg>
  );
}

const GAUGE_RADIUS = 37;
const GAUGE_LENGTH = 2 * Math.PI * GAUGE_RADIUS;

/**
 * A plate inside a ring that fills with the points earned in the rank. The top rank
 * has no points, so its ring is drawn full.
 */
export function GaugePlate({
  rank,
  emblem,
  points,
  top,
  size,
}: {
  rank: string;
  emblem: RankEmblem | undefined;
  points: number;
  top: boolean;
  size: number;
}) {
  const filled = top ? GAUGE_LENGTH : (GAUGE_LENGTH * points) / 100;
  const dash = `${filled.toFixed(1)} ${GAUGE_LENGTH.toFixed(1)}`;
  return (
    <span
      class="gauge"
      style={`width:${String(size)}px;height:${String(size)}px`}
    >
      <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
        <circle class="track" cx="40" cy="40" r={GAUGE_RADIUS} />
        {filled > 0 && (
          <>
            <circle
              class="arc-rim"
              cx="40"
              cy="40"
              r={GAUGE_RADIUS}
              stroke-dasharray={dash}
              transform="rotate(-90 40 40)"
            />
            <circle
              class="arc"
              cx="40"
              cy="40"
              r={GAUGE_RADIUS}
              stroke={rankColor(emblem)}
              stroke-dasharray={dash}
              transform="rotate(-90 40 40)"
            />
          </>
        )}
      </svg>
      <Emblem rank={rank} emblem={emblem} size={Math.round(size * 0.74)} />
    </span>
  );
}
