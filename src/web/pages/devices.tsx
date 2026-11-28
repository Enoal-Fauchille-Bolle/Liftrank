import type { SessionRow } from "../auth/sessions.ts";
import { deviceName } from "../auth/user-agent.ts";
import { FormCard } from "./layout.tsx";
import { text } from "../language.ts";

export const DEVICES_CARD = "devices-card";

/** What the last form of the card did. */
export type DevicesOutcome = "logged-out" | "logged-out-others" | "gone";

export interface DevicesSection {
  /** Every login that has not expired. */
  readonly sessions: readonly SessionRow[];
  /** The id of the login viewing the page. */
  readonly currentId: string;
  readonly now: Date;
  readonly outcome?: DevicesOutcome | undefined;
}

/** Longest part of an unrecognised User-Agent written on the line itself. */
const RAW_LABEL_MAX = 40;

/** The current login first, then the most recently used, then the newest. */
function orderDevices(
  sessions: readonly SessionRow[],
  currentId: string,
): SessionRow[] {
  const rank = (row: SessionRow) => (row.id === currentId ? 0 : 1);
  return [...sessions].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (b.lastSeenAt ?? "").localeCompare(a.lastSeenAt ?? "") ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

/**
 * The name written on a line, and the raw User-Agent to show on demand when the name
 * leaves part of it unread.
 */
function deviceLabel(userAgent: string | null): {
  readonly label: string;
  readonly raw?: string;
} {
  const s = text().settings.devices;
  if (userAgent === null) return { label: s.unrecorded };
  const { browser, system } = deviceName(userAgent);
  if (browser === undefined && system === undefined && userAgent !== "") {
    const chars = Array.from(userAgent);
    return chars.length > RAW_LABEL_MAX
      ? {
          label: `${chars.slice(0, RAW_LABEL_MAX).join("").trimEnd()}…`,
          raw: userAgent,
        }
      : { label: userAgent };
  }
  const label = `${browser ?? s.unknownBrowser} · ${system ?? s.unknownSystem}`;
  const partial = browser === undefined || system === undefined;
  return partial && userAgent !== "" ? { label, raw: userAgent } : { label };
}

const pad = (n: number) => String(n).padStart(2, "0");
/** `DD/MM` in the server's time zone, as the other times of the site. */
const dayMonth = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};

function Line({
  row,
  current,
  now,
  index,
}: {
  row: SessionRow;
  current: boolean;
  now: Date;
  index: number;
}) {
  const s = text().settings.devices;
  const { label, raw } = deviceLabel(row.userAgent);
  const tip = `device-tip-${String(index)}`;
  const seen =
    row.lastSeenAt === null
      ? s.notSeen
      : s.seen(
          Math.max(
            0,
            Math.floor((now.getTime() - Date.parse(row.lastSeenAt)) / 60_000),
          ),
        );
  return (
    <li class="device">
      <div class="device-info">
        <p class="device-name">
          {raw === undefined ? (
            <span>{label}</span>
          ) : (
            // The devices script shows the box on hover, tap and focus; without it the
            // browser's own tooltip remains for a mouse.
            <span class="device-ua">
              <button
                type="button"
                class="device-label"
                aria-describedby={tip}
                title={raw}
              >
                {label}
              </button>
              <span class="tip device-tip" id={tip} role="tooltip" hidden>
                <span class="tip-date">{s.raw}</span>
                <span class="device-raw">{raw}</span>
              </span>
            </span>
          )}
          {current && <span class="device-here">{s.current}</span>}
        </p>
        <p class="device-meta">
          {s.dates(dayMonth(row.createdAt), dayMonth(row.expiresAt))} · {seen}
        </p>
      </div>
      {!current && (
        <form
          method="post"
          action={`/settings/devices/logout#${DEVICES_CARD}`}
          data-swap=""
        >
          <input type="hidden" name="id" value={row.id} />
          <button type="submit" class="quiet">
            {s.logout}
            <span class="visually-hidden"> {label}</span>
          </button>
        </form>
      )}
    </li>
  );
}

/**
 * Every browser logged in to the account, the current one first. Each other line logs
 * its browser out, and one button logs out all of them; neither asks for the password,
 * since a login can always be made again.
 */
export function DevicesCard({
  section,
  order,
}: {
  section: DevicesSection;
  order: number;
}) {
  const s = text().settings.devices;
  const rows = orderDevices(section.sessions, section.currentId);
  const others = rows.some((row) => row.id !== section.currentId);
  const outcome =
    section.outcome === undefined
      ? undefined
      : {
          "logged-out": s.loggedOut,
          "logged-out-others": s.loggedOutOthers,
          gone: s.gone,
        }[section.outcome];
  return (
    <FormCard id={DEVICES_CARD} order={order}>
      <h2>{s.title}</h2>
      {outcome !== undefined && (
        <p class="notice" role="status">
          {outcome}
        </p>
      )}
      <ul class="devices">
        {rows.map((row, index) => (
          <Line
            row={row}
            current={row.id === section.currentId}
            now={section.now}
            index={index}
          />
        ))}
      </ul>
      {others ? (
        <form
          method="post"
          action={`/settings/devices/logout-others#${DEVICES_CARD}`}
          data-swap=""
        >
          <button type="submit">{s.logoutOthers}</button>
        </form>
      ) : (
        <p class="hint devices-none">{s.none}</p>
      )}
    </FormCard>
  );
}
