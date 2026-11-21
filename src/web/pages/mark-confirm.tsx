import { WINDOW_DAYS } from "../../ranking/index.ts";
import type { MarkPreview, RankMove } from "../mark-preview.ts";
import { strings } from "../strings.ts";
import { Layout, type NavPage } from "./layout.tsx";

/** Dates of the history listed before « Et n autres dates ». */
export const HISTORY_LIMIT = 12;

function Moves({ moves }: { moves: readonly RankMove[] }) {
  return (
    <ul class="mark-moves">
      {moves.map((m) => (
        <li>
          <span>{m.name}</span>
          <span>
            {m.before} → <strong>{m.after}</strong>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** What a change of marks changes, what it does not and why: the body of the window. */
export function MarkPreviewSection({ preview }: { preview: MarkPreview }) {
  const p = strings.marks.preview;
  const reached = preview.out.length + preview.back.length > 0;
  const shown = preview.history.slice(0, HISTORY_LIMIT);
  return (
    <section class="mark-preview">
      <h2>{p.asked}</h2>
      <ul>
        {preview.asked.map((line) => (
          <li>{line}</li>
        ))}
      </ul>
      {preview.out.length > 0 && (
        <>
          <h3>{p.out}</h3>
          <ul>
            {preview.out.map((g) => (
              <li>{p.group(g.exercise, g.count, g.dates)}</li>
            ))}
          </ul>
        </>
      )}
      {preview.back.length > 0 && (
        <>
          <h3>{p.back}</h3>
          <ul>
            {preview.back.map((g) => (
              <li>{p.group(g.exercise, g.count, g.dates)}</li>
            ))}
          </ul>
        </>
      )}
      {!reached && <p>{p.noSet}</p>}
      <p class="muted">{p.why}</p>
      {preview.cleared > 0 && <p class="muted">{p.cleared(preview.cleared)}</p>}

      <h2>{p.current}</h2>
      {preview.current.length === 0 ? (
        <p>{p.currentSame}</p>
      ) : (
        <>
          <Moves moves={preview.current} />
          <p class="muted">{p.othersSame}</p>
        </>
      )}
      {preview.onlyOld && <p class="muted">{p.onlyOld(WINDOW_DAYS)}</p>}

      <h2>{p.history}</h2>
      {preview.history.length === 0 ? (
        <p>{p.historySame}</p>
      ) : (
        <>
          <Moves moves={shown} />
          {preview.history.length > shown.length && (
            <p class="muted">
              {p.historyMore(preview.history.length - shown.length)}
            </p>
          )}
          <p class="muted">{p.historyWhy(WINDOW_DAYS)}</p>
        </>
      )}
    </section>
  );
}

/**
 * The confirmation page, also read by the script that shows it in a window: the preview,
 * then the same fields sent again with `confirm`, and a way back.
 */
export function MarkConfirmPage({
  preview,
  fields,
  back,
  nav,
}: {
  /** `undefined` when nothing would change. */
  preview: MarkPreview | undefined;
  fields: readonly (readonly [string, string])[];
  back: string;
  nav: NavPage;
}) {
  const p = strings.marks.preview;
  return (
    <Layout title={`${p.title} · ${strings.appName}`} nav={nav}>
      <h1>{p.title}</h1>
      {preview === undefined ? (
        <p>{p.nothing}</p>
      ) : (
        <MarkPreviewSection preview={preview} />
      )}
      <form class="mark-confirm" method="post" action="/marks">
        {fields.map(([name, value]) => (
          <input type="hidden" name={name} value={value} />
        ))}
        <input type="hidden" name="confirm" value="1" />
        <div class="mark-actions">
          <a class="button quiet" href={back}>
            {p.cancel}
          </a>
          {preview !== undefined && (
            <button type="submit" class="button">
              {p.confirm}
            </button>
          )}
        </div>
      </form>
    </Layout>
  );
}
