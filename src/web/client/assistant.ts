// The assistant's page: its links and forms, marked `data-chat`, load in the background
// and only the parts that change are replaced, so the question being typed stays. An
// answer being written comes as server-sent events, already turned into HTML by the
// server. Without this script the same links and forms load the page.

/** The parts redrawn, by id. The question field is not one of them. */
const MODEL = "chat-model";
const USAGE = "chat-usage";
const PARTS = [
  "chat-list",
  "chat",
  "chat-action",
  "chat-refused",
  MODEL,
  USAGE,
];
const CHAT = "data-chat";
/** Tells the chart script new charts may be in, as `CHARTS_SWAPPED` in `chart.ts`. */
const CHARTS_SWAPPED = "charts-swapped";
/** How close to its end the page must be to follow the text, in pixels. */
const FOLLOW = 120;

const field = () => document.querySelector<HTMLTextAreaElement>("#ask");

/** A phone, whose keyboard covers the page and needs its Enter key for a new line. */
const touches = () => window.matchMedia("(pointer: coarse)").matches;

const atEnd = () =>
  window.innerHeight + window.scrollY >=
  document.documentElement.scrollHeight - FOLLOW;

const toEnd = () => {
  window.scrollTo({ top: document.documentElement.scrollHeight });
};

/** Grows the field with its text, for browsers without `field-sizing`. */
function fit() {
  const ask = field();
  if (ask === null || CSS.supports("field-sizing", "content")) return;
  ask.style.height = "auto";
  ask.style.height = `${String(ask.scrollHeight + 2)}px`;
}

/**
 * Draws a page the server sent. False when it is another page, such as the login.
 * `picking`: a model being chosen stays so.
 */
function draw(html: string, picking = false): boolean {
  const fresh = new DOMParser().parseFromString(html, "text/html");
  const page = document.querySelector("#chat-page");
  const freshPage = fresh.querySelector("#chat-page");
  if (page === null || freshPage === null) return false;
  document.title = fresh.title;
  // The question field comes or goes with the access to the AI.
  const hasField = fresh.querySelector("#ask") !== null;
  if (hasField !== (field() !== null)) {
    page.replaceWith(document.adoptNode(freshPage));
    return true;
  }
  page.className = freshPage.className;
  for (const id of PARTS) {
    const part = document.getElementById(id);
    const next = fresh.getElementById(id);
    if (part === null || next === null) continue;
    if (id === MODEL && picking && part.querySelector("form")) continue;
    part.replaceChildren(...document.adoptNode(next).childNodes);
  }
  const veil = page.querySelector(".chat-veil");
  const nextVeil = freshPage.querySelector(".chat-veil");
  if (veil !== null && nextVeil !== null) veil.replaceWith(nextVeil);
  const status = document.getElementById("chat-status");
  const nextStatus = fresh.getElementById("chat-status")?.textContent ?? "";
  // Written again, the same text would be read again.
  if (status !== null && status.textContent !== nextStatus) {
    status.textContent = nextStatus;
  }
  return true;
}

/** Says in a link that its page is on its way. Returns what puts the link back. */
function wait(link: HTMLAnchorElement): () => void {
  const said = link.dataset["wait"];
  const label = link.querySelector("span");
  if (said === undefined || label === null) return () => undefined;
  const before = label.textContent;
  const { ariaLabel } = link;
  link.ariaBusy = "true";
  link.ariaLabel = said;
  label.textContent = said;
  const status = document.getElementById("chat-status");
  if (status !== null) status.textContent = said;
  return () => {
    link.ariaBusy = null;
    link.ariaLabel = ariaLabel;
    label.textContent = before;
  };
}

class Chat {
  #request: AbortController | undefined;
  /** A slow link being followed, which an answer that ends must not cut short. */
  #waiting: Promise<unknown> | undefined;

  constructor() {
    document.addEventListener("click", (event) => {
      this.#onClick(event);
    });
    document.addEventListener("submit", (event) => {
      this.#onSubmit(event);
    });
    document.addEventListener("keydown", (event) => {
      this.#onKey(event);
    });
    document.addEventListener("input", (event) => {
      if (event.target === field()) fit();
    });
  }

  /** Loads a page and draws it. Undefined when it failed or another request took over. */
  async load(url: string, init: RequestInit = {}, picking = false) {
    this.#request?.abort();
    const request = new AbortController();
    this.#request = request;
    const offline = document.getElementById("chat-offline");
    try {
      const response = await fetch(url, { ...init, signal: request.signal });
      const html = await response.text();
      if (this.#request !== request) return;
      if (offline !== null) offline.hidden = true;
      if (!draw(html, picking)) {
        window.location.assign(response.redirected ? response.url : url);
        return;
      }
      document.dispatchEvent(new Event(CHARTS_SWAPPED));
      return response;
    } catch (error) {
      if (request.signal.aborted) return;
      console.warn("The assistant did not load", error);
      // The question stays in its field, to be sent again.
      if (offline !== null) offline.hidden = false;
      return;
    }
  }

  /** Draws the page again after a change on the server, without moving its address. */
  async refresh() {
    await this.#waiting;
    const follow = atEnd();
    const url = new URL(window.location.href);
    url.search = "?refresh=1";
    if (document.querySelector(".list-open") !== null) {
      url.search = "?list=open";
    }
    if (document.querySelector(`#${USAGE} dl`) !== null) {
      url.searchParams.set("usage", "open");
    }
    const drawn = await this.load(url.href, {}, true);
    if (drawn !== undefined && follow) toEnd();
  }

  #onClick(event: MouseEvent) {
    // A new tab or window, or a click another script handled: the browser does it.
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>(`a[${CHAT}]`);
    if (link === null) return;
    event.preventDefault();
    void this.#follow(link);
  }

  async #follow(link: HTMLAnchorElement) {
    const { href } = link;
    const stays = link.getAttribute(CHAT) === "stay";
    if (link.ariaBusy === "true") return;
    const done = wait(link);
    const loading = this.load(href);
    if (link.ariaBusy === "true") this.#waiting = loading;
    const loaded = await loading;
    done();
    if (loaded === undefined) return;
    if (stays) {
      focusAfter(new URL(href).searchParams);
      return;
    }
    if (href !== window.location.href) {
      // The mark `swap.ts` reads to come back here with Back.
      window.history.pushState({ swap: true }, "", href);
    }
    toEnd();
    if (!touches()) field()?.focus();
  }

  #onSubmit(event: SubmitEvent) {
    const form = event.target;
    if (event.defaultPrevented || !(form instanceof HTMLFormElement)) return;
    if (!form.hasAttribute(CHAT)) return;
    event.preventDefault();
    void this.#send(form, event.submitter);
  }

  async #send(form: HTMLFormElement, submitter: HTMLElement | null) {
    const asks = form.getAttribute(CHAT) === "ask";
    // An answer is being written: its button stops it, and the field waits.
    if (asks && form.querySelector("[form=chat-stop]") !== null) return;
    const body = new URLSearchParams();
    for (const [name, value] of new FormData(form, submitter)) {
      if (typeof value === "string") body.append(name, value);
    }
    const response = await this.load(form.action, { method: "POST", body });
    if (response === undefined) return;
    if (form.getAttribute(CHAT) === "model") {
      // A new conversation keeps the model chosen in its address.
      if (response.redirected) {
        window.history.replaceState({ swap: true }, "", response.url);
      }
      const wrong = document.querySelector<HTMLElement>(
        `#${MODEL} [aria-invalid]`,
      );
      (wrong ?? field())?.focus({ preventScroll: true });
      return;
    }
    if (response.redirected) {
      const { pathname } = new URL(response.url);
      window.history.replaceState({ swap: true }, "", pathname);
    }
    if (form.getAttribute(CHAT) === "card") {
      // What was answered stays in sight, and is read.
      const card = form.closest(".approval, .answered")?.id ?? "";
      document.getElementById(card)?.focus({ preventScroll: true });
      return;
    }
    const ask = field();
    if (asks && response.ok && ask !== null) {
      ask.value = "";
      fit();
    }
    if (form.classList.contains("chat-delete")) {
      document.querySelector<HTMLElement>(".chat-list .chat-new")?.focus();
      return;
    }
    toEnd();
    ask?.focus({ preventScroll: true });
  }

  /** Enter sends and Shift+Enter starts a line, except on a phone's keyboard. */
  #onKey(event: KeyboardEvent) {
    if (event.key === "Escape") {
      const open = document.querySelector<HTMLElement>(".list-open .chat-veil");
      // Only where the list covers the page.
      if (open?.checkVisibility() === true) open.click();
      return;
    }
    const ask = field();
    if (event.key !== "Enter" || ask === null || event.target !== ask) return;
    if (event.shiftKey || event.isComposing) return;
    if (touches()) return;
    event.preventDefault();
    if (ask.value.trim() !== "") ask.form?.requestSubmit();
  }
}

/** The pressed link is gone with the old list: what it opened takes the focus. */
function focusAfter(asked: URLSearchParams) {
  const target = asked.has("delete")
    ? ".chat-delete .button"
    : asked.has("models")
      ? `#${MODEL} :is(a, select, input)`
      : asked.has("usage")
        ? `#${USAGE} a`
        : asked.get("list") === "open"
          ? ".chat-list-top .chat-icon"
          : ".chat-head .chat-show";
  document.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
}

const chat = new Chat();

/**
 * Where an answer is being written. The server sends its whole text at each change, then
 * says when the page has something else to show.
 */
class LiveAnswer extends HTMLElement {
  #events: EventSource | undefined;
  /** Charts and cards by id. The text only holds their places, so each comes once. */
  readonly #parts = new Map<string, Element>();

  connectedCallback() {
    const source = this.dataset["source"];
    if (source === undefined) return;
    const events = new EventSource(source);
    this.#events = events;
    let fresh = false;
    events.addEventListener("part", (event: MessageEvent<string>) => {
      const sent = document.createElement("template");
      sent.innerHTML = event.data;
      const part = sent.content.firstElementChild;
      if (part === null) return;
      this.#parts.set(part.id, part);
      fresh = true;
    });
    events.addEventListener("text", (event: MessageEvent<string>) => {
      const follow = atEnd();
      this.innerHTML = event.data;
      for (const slot of this.querySelectorAll<HTMLElement>("[data-slot]")) {
        const part = this.#parts.get(slot.dataset["slot"] ?? "");
        if (part !== undefined) slot.replaceWith(part);
      }
      if (fresh) document.dispatchEvent(new Event(CHARTS_SWAPPED));
      fresh = false;
      if (follow) toEnd();
    });
    events.addEventListener("change", () => {
      events.close();
      void chat.refresh();
    });
    events.addEventListener("error", () => {
      // The browser tries again by itself, unless the server refused, as after a logout.
      if (events.readyState === EventSource.CLOSED) void chat.refresh();
    });
  }

  disconnectedCallback() {
    this.#events?.close();
  }
}

customElements.define("live-answer", LiveAnswer);
fit();
toEnd();
