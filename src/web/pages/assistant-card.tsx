// The card of a change the assistant proposes: what changes, what it does to the current
// ranks, and the two buttons. Once answered, one line is left.
import type { Card, Proposal } from "../../db/conversations.ts";
import type { CardView } from "../assistant-changes.ts";
import { text } from "../language.ts";
import type { RankMove } from "../mark-preview.ts";

/** What the cards say, from the data of the moment. */
export interface CardSources {
  readonly card: (id: number) => Card | undefined;
  /** Undefined once the change is no longer possible. */
  readonly view: (proposal: Proposal) => CardView | undefined;
  readonly done: (proposal: Proposal) => string;
  /** The card just approved after its data had moved: nothing was saved. */
  readonly moved?: number | undefined;
}

/** Ranks shown before the others are unfolded. */
const SHOWN = 3;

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

/** A card to answer; without `action`, the answer that proposes it is still written. */
export function ProposedCard({
  id,
  view,
  action,
  moved = false,
}: {
  id: string;
  view: CardView;
  action?: string;
  moved?: boolean;
}) {
  const c = text().assistant.card;
  const { moves } = view;
  const more = moves.slice(SHOWN);
  const waits = action === undefined;
  return (
    <section
      class="approval"
      id={id}
      tabindex={-1}
      aria-labelledby={`${id}-title`}
    >
      <p class="eyebrow">{c.proposed}</p>
      <h2 id={`${id}-title`}>{view.title}</h2>
      {moved && <p class="error">{c.moved}</p>}
      <dl>
        {view.facts.map(([label, value]) => (
          <div>
            <dt>{label}</dt>
            <dd>
              {typeof value === "string"
                ? value
                : value.map((line) => <span>{line}</span>)}
            </dd>
          </div>
        ))}
      </dl>
      <h3>{c.effect}</h3>
      {moves.length === 0 ? (
        <p>{view.same}</p>
      ) : (
        <Moves moves={moves.slice(0, SHOWN)} />
      )}
      {more.length > 0 && (
        <details>
          <summary>{c.more(more.length)}</summary>
          <Moves moves={more} />
        </details>
      )}
      <p class="hint">{view.note}</p>
      <form method="post" action={action} class="row-actions" data-chat="card">
        <input type="hidden" name="token" value={view.token} />
        <button type="submit" name="answer" value="approve" disabled={waits}>
          {c.approve}
        </button>
        <button
          type="submit"
          class="quiet"
          name="answer"
          value="refuse"
          disabled={waits}
        >
          {c.refuse}
        </button>
      </form>
    </section>
  );
}

/** A card of a conversation, to answer or answered. */
export function AnswerCard({
  id,
  conversation,
  sources,
}: {
  id: number;
  conversation: number;
  sources: CardSources;
}) {
  const card = sources.card(id);
  if (card === undefined) return null;
  const c = text().assistant.card;
  const name = `card-${String(id)}`;
  const action = `/assistant/${String(conversation)}/cards/${String(id)}`;
  const view = card.state === "proposed" ? sources.view(card) : undefined;
  if (view !== undefined) {
    return (
      <ProposedCard
        id={name}
        view={view}
        action={action}
        moved={sources.moved === id}
      />
    );
  }
  const state = card.state === "proposed" ? "outdated" : card.state;
  return (
    <section
      class={state === "approved" ? "answered" : "answered muted"}
      id={name}
      tabindex={-1}
    >
      <p class="eyebrow">{c[state]}</p>
      <p>
        {state === "approved"
          ? sources.done(card)
          : state === "refused"
            ? c.unchanged(c.title[card.kind])
            : c.impossible(c.title[card.kind])}
      </p>
      {state === "refused" && (
        <form method="post" action={action} data-chat="card">
          <button type="submit" class="quiet" name="answer" value="undo">
            {c.undoRefusal}
          </button>
        </form>
      )}
    </section>
  );
}
