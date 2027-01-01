import type { PropsWithChildren } from "hono/jsx";
import type { Failure, Phase, Written } from "../../assistant/answers.ts";
import type { AssistantProvider } from "../../db/assistant-settings.ts";
import type { Message, ReadItem } from "../../db/conversations.ts";
import {
  contextShare,
  priceText,
  tokensText,
  type Spending,
} from "../assistant-cost.ts";
import { frenchDate } from "../history.ts";
import { text } from "../language.ts";
import {
  AnswerCard,
  ProposedCard,
  type CardSources,
} from "./assistant-card.tsx";
import { AnswerChart, type ChartSources } from "./assistant-chart.tsx";
import {
  ASSISTANT_CARD,
  ASSISTANT_RATES,
  ModelForm,
  problemText,
  type ModelPicking,
} from "./assistant-settings.tsx";
import { BRAND_PLATE, Emblem } from "./emblem.tsx";
import { Layout } from "./layout.tsx";
import { Markdown } from "./markdown.tsx";

/** Longest question accepted, in characters. */
export const QUESTION_MAX = 10_000;

/** The list on a wide screen is shown unless hidden; on a narrow one it must be opened. */
export type ListState = "default" | "open" | "hidden";

export interface ListedConversation {
  readonly id: number;
  readonly title: string;
  /** Of its last message, `YYYY-MM-DD`. */
  readonly date: string;
}

export interface OpenedConversation {
  readonly id: number;
  readonly title: string;
  readonly messages: readonly Message[];
  /** What is being written, if anything. */
  readonly live:
    | {
        readonly phase: Phase;
        readonly written: readonly Written[];
        readonly reads: readonly ReadItem[];
      }
    | undefined;
  readonly failure: Failure | undefined;
}

/** What the charts and the cards of the answers are drawn from. */
export interface PartSources {
  readonly charts: ChartSources;
  readonly cards: CardSources;
}

export interface AssistantView {
  readonly conversations: readonly ListedConversation[];
  /** Undefined for a new conversation. */
  readonly current: OpenedConversation | undefined;
  /** What is missing before a question can be asked, if anything. */
  readonly missing: "access" | "key" | "model" | undefined;
  readonly provider: AssistantProvider | undefined;
  /** The one that answers in this conversation. */
  readonly model: string | undefined;
  /** Chosen for a new conversation, which has no row yet to keep it. */
  readonly chosen: string | undefined;
  /** Set while the model is being changed. */
  readonly picking: ModelPicking | undefined;
  /** What the conversation took so far, once something is known of it. */
  readonly spending: Spending | undefined;
  /** True while its details are shown. */
  readonly spendingOpen: boolean;
  readonly list: ListState;
  readonly sources: PartSources;
  /** The conversation whose deletion waits for a yes. */
  readonly deleting: number | undefined;
  /** A question that was not taken, and why. */
  readonly refused?:
    | {
        readonly question: string;
        readonly why: "empty" | "long" | "busy" | "gone";
      }
    | undefined;
}

const ICONS = {
  plus: "M12 5v14M5 12h14",
  /** A page with its left column marked. */
  column: "M4 5h16v14H4zM9.5 5v14",
  bin: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5",
  send: "M12 19V5M6 11l6-6 6 6",
  stop: "M7 7h10v10H7z",
  down: "M7 10l5 5 5-5",
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** A link of this page: the script loads it in the background. */
function ChatLink({
  href,
  stay = false,
  children,
  ...rest
}: PropsWithChildren<{
  href: string;
  /** Redraws the page without changing its address. */
  stay?: boolean;
  class?: string;
  /** Said in the link until its page comes. */
  "data-wait"?: string;
  title?: string;
  "aria-label"?: string;
  "aria-current"?: "page" | undefined;
  "aria-expanded"?: "true" | "false";
}>) {
  return (
    <a href={href} data-chat={stay ? "stay" : ""} {...rest}>
      {children}
    </a>
  );
}

const NEW = "/assistant/new";
const addressOf = (conversation: { id: number } | undefined) =>
  conversation === undefined ? NEW : `/assistant/${String(conversation.id)}`;

/** This page drawn another way. */
function hereWith(
  { current, chosen }: AssistantView,
  query: Record<string, string>,
): string {
  const model = chosen === undefined ? {} : { model: chosen };
  const params = new URLSearchParams({ ...model, ...query });
  return `${addressOf(current)}?${params.toString()}`;
}

function ConversationList({ view }: { view: AssistantView }) {
  const a = text().assistant;
  return (
    <aside class="chat-list" aria-label={a.list}>
      <div id="chat-list">
        <div class="chat-list-top">
          <h2>{a.list}</h2>
          <ChatLink
            class="chat-icon"
            href={hereWith(view, { list: "hidden" })}
            stay
            title={a.hide}
            aria-label={a.hide}
          >
            <Icon name="column" />
          </ChatLink>
        </div>
        <ChatLink class="button quiet chat-new" href={NEW}>
          <Icon name="plus" />
          {a.create}
        </ChatLink>
        {view.conversations.length === 0 ? (
          <p class="hint chat-none">{a.none}</p>
        ) : (
          <ul>
            {view.conversations.map((conversation) => {
              const { id, title, date } = conversation;
              const isCurrent = id === view.current?.id;
              return (
                <li class={isCurrent ? "is-current" : undefined}>
                  {id === view.deleting ? (
                    <form
                      method="post"
                      action={`/assistant/${String(id)}/delete`}
                      class="chat-delete"
                      data-chat=""
                    >
                      <input
                        type="hidden"
                        name="back"
                        value={isCurrent ? "" : String(view.current?.id ?? "")}
                      />
                      <p>{a.deleteAsk(title)}</p>
                      <div>
                        <button type="submit">{a.delete}</button>
                        <ChatLink
                          class="button quiet"
                          href={hereWith(view, { list: "open" })}
                          stay
                        >
                          {text().settings.cancel}
                        </ChatLink>
                      </div>
                    </form>
                  ) : (
                    <>
                      <ChatLink
                        class="chat-open"
                        href={addressOf(conversation)}
                        aria-current={isCurrent ? "page" : undefined}
                      >
                        <span class="chat-title">{title}</span>
                        <span class="chat-date">{frenchDate(date)}</span>
                      </ChatLink>
                      <ChatLink
                        class="chat-icon"
                        href={hereWith(view, {
                          list: "open",
                          delete: String(id),
                        })}
                        stay
                        title={a.delete}
                        aria-label={a.deleteAsk(title)}
                      >
                        <Icon name="bin" />
                      </ChatLink>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}

function Answer({ children }: PropsWithChildren) {
  return (
    <section class="chat-answer" aria-label={text().assistant.answer}>
      <span class="chat-avatar" aria-hidden="true">
        <Emblem rank="" emblem={BRAND_PLATE} size={32} />
      </span>
      <div class="chat-content">{children}</div>
    </section>
  );
}

function readText({ what, name, from, to }: ReadItem): string {
  const r = text().assistant.read;
  const period = r.period(from, to);
  switch (what) {
    case "exercise":
      return r.exercise(name ?? "") + period;
    case "needs":
      return r.needs(name ?? "");
    case "session":
      return r.session(from ?? "");
    case "records":
    case "counts":
      return r[what](name) + period;
    default:
      return r[what] + period;
  }
}

/** What was read of the user's data, so sent to the provider. */
function ReadLine({ items }: { items: readonly ReadItem[] }) {
  if (items.length === 0) return null;
  const list = [...new Set(items.map(readText))].join(", ");
  return <p class="chat-note chat-read">{text().assistant.read.label(list)}</p>;
}

/** The id of a chart or card of the answer being written, or that failed: one at a time. */
export const livePart = (index: number) => `part-live-${String(index)}`;

/** A part that is not text. A card waits for the end of the answer to be approved. */
export function LivePart({
  part,
  index,
  sources,
}: {
  part: Exclude<Written, { type: "text" }>;
  index: number;
  sources: PartSources;
}) {
  const id = livePart(index);
  if (part.type === "chart") {
    return <AnswerChart ask={part.ask} id={id} sources={sources.charts} />;
  }
  const view = sources.cards.view(part);
  return view === undefined ? (
    <div id={id} />
  ) : (
    <ProposedCard id={id} view={view} />
  );
}

/** What is written and read so far, sent again at each change as the answer comes. */
export function LiveText({
  written,
  reads,
  sources,
}: {
  written: readonly Written[];
  reads: readonly ReadItem[];
  /** Without them, a place the script fills with the part sent once beside the text. */
  sources?: PartSources;
}) {
  return (
    <>
      {written.map((part, i) =>
        part.type === "text" ? (
          <Markdown text={part.text} writing={i === written.length - 1} />
        ) : sources === undefined ? (
          <div data-slot={livePart(i)} />
        ) : (
          <LivePart part={part} index={i} sources={sources} />
        ),
      )}
      <ReadLine items={reads} />
      <p class="chat-writing" aria-hidden="true">
        <span />
        <span />
        <span />
      </p>
    </>
  );
}

function MessageView({
  message,
  conversation,
  sources,
}: {
  message: Message;
  conversation: number;
  sources: PartSources;
}) {
  const a = text().assistant;
  if (message.role === "user") {
    return (
      <p class="chat-question">
        {message.parts.map((part) => (part.type === "text" ? part.text : ""))}
      </p>
    );
  }
  return (
    <Answer>
      {message.parts.map((part, i) => {
        switch (part.type) {
          case "text":
            return <Markdown text={part.text} />;
          case "chart":
            return (
              <AnswerChart
                ask={part.ask}
                id={`chart-${String(message.id)}-${String(i)}`}
                sources={sources.charts}
              />
            );
          case "card":
            return (
              <AnswerCard
                id={part.id}
                conversation={conversation}
                sources={sources.cards}
              />
            );
          case "cut":
            return <p class="chat-note">{a.cut[part.why]}</p>;
          case "read":
            return <ReadLine items={part.items} />;
        }
      })}
      {message.stopped && <p class="chat-note">{a.errors.stopped}</p>}
    </Answer>
  );
}

/** The last question has no answer: why, and the button that asks it again. */
function Unanswered({
  conversation,
  view,
}: {
  conversation: OpenedConversation;
  view: AssistantView;
}) {
  const a = text().assistant;
  const problem = conversation.failure?.problem;
  const written = conversation.failure?.written ?? [];
  return (
    <Answer>
      {written.map((part, i) =>
        part.type === "text" ? (
          <Markdown text={part.text} />
        ) : (
          <LivePart part={part} index={i} sources={view.sources} />
        ),
      )}
      {view.missing !== undefined ? (
        <p class="chat-note">{a.unanswered}</p>
      ) : problem?.kind === "stopped" ? (
        <p class="chat-note">{a.errors.stopped}</p>
      ) : (
        <p class="error">
          {problem === undefined
            ? a.interrupted
            : problemText(problem, view.provider ?? "compatible")}
        </p>
      )}
      <ReadLine items={conversation.failure?.reads ?? []} />
      {view.missing === undefined && (
        <form
          method="post"
          action={`${addressOf(conversation)}/retry`}
          class="chat-retry"
          data-chat=""
        >
          <button type="submit" class="quiet">
            {a.retry}
          </button>
        </form>
      )}
    </Answer>
  );
}

function Messages({
  conversation,
  view,
}: {
  conversation: OpenedConversation;
  view: AssistantView;
}) {
  const { messages, live } = conversation;
  const source = (phase: Phase) =>
    `${addressOf(conversation)}/live?phase=${phase}`;
  return (
    <>
      {messages.map((message) => (
        <MessageView
          message={message}
          conversation={conversation.id}
          sources={view.sources}
        />
      ))}
      {live?.phase === "answer" ? (
        <Answer>
          <live-answer data-source={source("answer")}>
            <LiveText
              written={live.written}
              reads={live.reads}
              sources={view.sources}
            />
          </live-answer>
          <noscript>
            <p>
              <a href={addressOf(conversation)}>{text().assistant.refresh}</a>
            </p>
          </noscript>
        </Answer>
      ) : (
        messages.at(-1)?.role === "user" && (
          <Unanswered conversation={conversation} view={view} />
        )
      )}
      {live?.phase === "title" && <live-answer data-source={source("title")} />}
    </>
  );
}

/** What the assistant does and what it needs, until there is a way to reach the AI. */
function Welcome({ view }: { view: AssistantView }) {
  const w = text().assistant.welcome;
  if (view.missing !== "access") return <p class="muted">{w.ask}</p>;
  return (
    <div class="form-card">
      <div class="form-body chat-welcome">
        <p>{w.does}</p>
        <p>{w.needs}</p>
        <p class="hint">{text().settings.assistant.sent}</p>
        <a class="button" href={`/settings#${ASSISTANT_CARD}`}>
          {w.add}
        </a>
      </div>
    </div>
  );
}

/** In place of the question field: what is missing, and where to add it. */
function MissingAccess({ view }: { view: AssistantView }) {
  const a = text().assistant;
  if (view.missing === undefined) return null;
  // A new conversation already says it in full.
  if (view.missing === "access" && view.current === undefined) return null;
  const query = view.missing === "model" ? "?assistant=models" : "";
  return (
    <div class="composer">
      <div class="composer-inner composer-missing">
        <p>{a.missing[view.missing]}</p>
        <a class="button" href={`/settings${query}#${ASSISTANT_CARD}`}>
          {view.missing === "access" ? a.welcome.add : a.openSettings}
        </a>
      </div>
    </div>
  );
}

/** The model of the conversation, and the form that changes it in its place. */
function ModelChoice({ view }: { view: AssistantView }) {
  const a = text().assistant;
  const { model, picking } = view;
  return (
    <div id="chat-model">
      {picking === undefined ? (
        <ChatLink
          class="button quiet chat-model"
          data-wait={a.model.loading}
          href={hereWith(view, { models: "open" })}
          stay
          title={a.model.change(model ?? "")}
          aria-label={a.model.change(model ?? "")}
        >
          <span>{model}</span>
          <Icon name="down" />
        </ChatLink>
      ) : (
        <ModelForm
          current={model}
          provider={view.provider ?? "compatible"}
          picking={picking}
          hint={a.model.scope}
          action={`${addressOf(view.current)}/model`}
          data-chat="model"
        >
          <ChatLink
            class="button quiet"
            href={hereWith(view, { models: "closed" })}
            stay
          >
            {text().settings.cancel}
          </ChatLink>
          <button type="submit">{a.model.choose}</button>
        </ModelForm>
      )}
    </div>
  );
}

/** What the conversation takes: a button that says it in short, and the details it opens. */
function Usage({ view }: { view: AssistantView }) {
  const { spending, spendingOpen: open } = view;
  if (spending === undefined) return null;
  const u = text().assistant.usage;
  const { context, limit, given, estimated, unpriced } = spending;
  const share = contextShare(spending);
  const price = priceText(spending);
  const size =
    context === undefined
      ? undefined
      : limit === undefined
        ? u.tokens(tokensText(context))
        : u.of(tokensText(context), tokensText(limit));
  const short = [
    share?.text ?? u.tokens(tokensText(context ?? spending.input)),
    ...(price === undefined ? [] : [price]),
  ].join(" · ");
  const summary = share === undefined ? short : `${u.context} ${short}`;
  const said = open ? u.hide(summary) : u.show(summary);
  return (
    <>
      <ChatLink
        class="button quiet chat-model chat-spent"
        href={hereWith(view, { usage: open ? "closed" : "open" })}
        stay
        title={said}
        aria-label={said}
        aria-expanded={open ? "true" : "false"}
      >
        <span>
          {share !== undefined && <span class="only-wide">{u.context} </span>}
          {short}
        </span>
        <Icon name="down" />
      </ChatLink>
      {open && (
        <dl class="chat-spending">
          {size !== undefined && (
            <div>
              <dt>
                {u.context}
                <small>{u.contextHint}</small>
              </dt>
              <dd>
                {size}
                {share !== undefined && (
                  <span class="chat-share" aria-hidden="true">
                    <span style={`width: ${(share.share * 100).toFixed(1)}%`} />
                  </span>
                )}
              </dd>
            </div>
          )}
          <div>
            <dt>
              {u.billed}
              <small>{u.billedHint}</small>
            </dt>
            <dd>
              {u.sentReceived(
                tokensText(spending.input),
                tokensText(spending.output),
              )}
            </dd>
          </div>
          <div>
            <dt>
              {u.priceTitle}
              <small>
                {unpriced.length > 0
                  ? u.noRates(unpriced.join(", "))
                  : given && estimated
                    ? u.mixed
                    : given
                      ? u.given
                      : u.estimated}
              </small>
            </dt>
            <dd>
              {price}
              {unpriced[0] !== undefined && (
                <a
                  class="button quiet"
                  href={`/settings?${new URLSearchParams({ rates: unpriced[0] }).toString()}#${ASSISTANT_RATES}`}
                >
                  {u.addRates}
                </a>
              )}
            </dd>
          </div>
        </dl>
      )}
    </>
  );
}

function Composer({ view }: { view: AssistantView }) {
  const a = text().assistant;
  const { current, refused } = view;
  const writing = current?.live?.phase === "answer";
  return (
    <div class="composer">
      <form method="post" action="/assistant/ask" data-chat="ask">
        <p class="error" id="chat-refused" role="alert">
          {refused === undefined
            ? ""
            : refused.why === "long"
              ? a.refused.long(QUESTION_MAX)
              : a.refused[refused.why]}
        </p>
        <p class="error" id="chat-offline" role="alert" hidden>
          {a.offline}
        </p>
        <div class="composer-inner">
          <label class="visually-hidden" for="ask">
            {a.question}
          </label>
          <textarea
            id="ask"
            name="question"
            rows={1}
            maxlength={QUESTION_MAX}
            autocomplete="off"
            required
            placeholder={a.placeholder}
          >
            {refused?.question ?? ""}
          </textarea>
          <span id="chat-action">
            <input
              type="hidden"
              name="conversation"
              value={current === undefined ? "" : String(current.id)}
            />
            {view.chosen !== undefined && (
              <input type="hidden" name="model" value={view.chosen} />
            )}
            {writing ? (
              <button
                type="submit"
                form="chat-stop"
                class="quiet"
                title={a.stop}
                aria-label={a.stop}
              >
                <Icon name="stop" />
              </button>
            ) : (
              <button type="submit" title={a.send} aria-label={a.send}>
                <Icon name="send" />
              </button>
            )}
          </span>
        </div>
      </form>
      <div class="under-ask">
        <ModelChoice view={view} />
        <div id="chat-usage">
          <Usage view={view} />
        </div>
      </div>
    </div>
  );
}

/** How the last answer ended, for screen readers. */
function endText(last: Message | undefined): string {
  const a = text().assistant;
  if (last?.role !== "assistant") return a.unanswered;
  return last.stopped ? a.errors.stopped : a.written;
}

export function AssistantPage({ view }: { view: AssistantView }) {
  const a = text().assistant;
  const { current } = view;
  const title = current?.title ?? a.create;
  const writing = current?.live?.phase === "answer";
  return (
    <Layout title={title} nav="assistant">
      <div class={`chat-page list-${view.list}`} id="chat-page">
        <ChatLink
          class="chat-veil"
          href={hereWith(view, { list: "default" })}
          stay
          aria-label={a.hide}
        />
        <ConversationList view={view} />
        <div class="chat-main">
          <div class="chat" id="chat">
            <div class="chat-head">
              <ChatLink
                class="chat-icon chat-show"
                href={hereWith(view, { list: "open" })}
                stay
                title={a.show}
                aria-label={a.show}
              >
                <Icon name="column" />
              </ChatLink>
              <h1>{title}</h1>
              <ChatLink
                class="chat-icon chat-show"
                href={NEW}
                title={a.create}
                aria-label={a.create}
              >
                <Icon name="plus" />
              </ChatLink>
            </div>
            {current === undefined ? (
              <Welcome view={view} />
            ) : (
              <Messages conversation={current} view={view} />
            )}
            {writing && (
              <form
                id="chat-stop"
                method="post"
                action={`${addressOf(current)}/stop`}
                data-chat=""
              />
            )}
          </div>
          {/* Read by screen readers when the script changes it. */}
          <p class="visually-hidden" id="chat-status" role="status">
            {current === undefined
              ? ""
              : writing
                ? a.writing
                : endText(current.messages.at(-1))}
          </p>
          {view.missing === undefined ? (
            <Composer view={view} />
          ) : (
            <MissingAccess view={view} />
          )}
        </div>
      </div>
      <script type="module" src="/static/swap.js"></script>
      <script type="module" src="/static/chart.js"></script>
      <script type="module" src="/static/assistant.js"></script>
    </Layout>
  );
}
