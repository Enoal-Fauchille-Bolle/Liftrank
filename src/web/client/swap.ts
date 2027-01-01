// Links and forms marked `data-swap` stay on the same page: the script loads their
// address, or sends the form, in the background and swaps in the `main` of the page the
// server returns, then changes the address. Without it, or when the request fails, the
// link loads its page and the form is sent as usual.

const LINK = "a[data-swap]";
const FORM = "form[data-swap]";
/** Tells the chart script new charts may be in, as `CHARTS_SWAPPED` in `chart.ts`. */
const CHARTS_SWAPPED = "charts-swapped";

/** Marks the history entries this script can swap back to. */
interface SwapState {
  readonly swap: true;
}

const isSwapState = (state: unknown): state is SwapState =>
  typeof state === "object" &&
  state !== null &&
  (state as Partial<SwapState>).swap === true;

/** A form sent in the background, and the button that sent it. */
interface Sent {
  readonly form: HTMLFormElement;
  readonly submitter: HTMLElement | null;
}

/** The address and body of a form, as the browser would send them. */
function formRequest(sent: Sent): { url: string; init: RequestInit } {
  const { form, submitter } = sent;
  const data = new FormData(form, submitter);
  const multipart = form.enctype === "multipart/form-data";
  const body = new URLSearchParams();
  if (!multipart) {
    for (const [name, value] of data) {
      if (typeof value === "string") body.append(name, value);
    }
  }
  return {
    url: form.action,
    init: {
      method: "POST",
      body: multipart ? data : body,
      headers: { Accept: "text/html" },
    },
  };
}

/** The new answer of a form: its card's message, else the button pressed again. */
function focusAnswer(sent: Sent, fresh: Element) {
  const card = sent.form.closest("[id]");
  const scope =
    card === null ? null : fresh.querySelector(`#${CSS.escape(card.id)}`);
  if (scope === null) return;
  const message = scope.querySelector<HTMLElement>(".notice, .error");
  if (message !== null) {
    message.tabIndex = -1;
    message.focus();
    return;
  }
  const button = sent.submitter;
  if (!(button instanceof HTMLButtonElement)) return;
  for (const candidate of scope.querySelectorAll<HTMLButtonElement>(
    "button[type=submit]",
  )) {
    if (candidate.name === button.name && candidate.value === button.value) {
      candidate.focus({ preventScroll: true });
      return;
    }
  }
}

/** Says in a slow link that its page is on its way. Returns what puts the link back. */
function wait(link: HTMLAnchorElement): () => void {
  const said = link.dataset["wait"];
  if (said === undefined) return () => undefined;
  const before = link.textContent;
  link.ariaBusy = "true";
  link.textContent = said;
  return () => {
    link.ariaBusy = null;
    link.textContent = before;
  };
}

class PageSwap {
  private request: AbortController | undefined;
  /** A form sent the usual way after a failed background request. */
  private native: HTMLFormElement | undefined;

  constructor() {
    // The first entry gets the mark too, so Back can swap to it.
    window.history.replaceState({ swap: true }, "", window.location.href);
    document.addEventListener("click", (event) => {
      this.onClick(event);
    });
    document.addEventListener("submit", (event) => {
      this.onSubmit(event);
    });
    window.addEventListener("popstate", (event) => {
      if (isSwapState(event.state)) void this.load(window.location.href, false);
    });
  }

  private onClick(event: MouseEvent) {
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
    const link = event.target.closest<HTMLAnchorElement>(LINK);
    if (link === null || link.origin !== window.location.origin) return;
    event.preventDefault();
    // The current option: nothing to load.
    if (link.href === window.location.href) return;
    if (link.ariaBusy === "true") return;
    const done = wait(link);
    void this.load(link.href, true, link.getAttribute("aria-label")).then(done);
  }

  private onSubmit(event: SubmitEvent) {
    if (event.defaultPrevented) return;
    if (!(event.target instanceof HTMLFormElement)) return;
    const form = event.target;
    if (!form.matches(FORM) || form === this.native) return;
    event.preventDefault();
    const submitter = event.submitter;
    // A button with a busy label stays pressed until the answer comes.
    if (submitter instanceof HTMLButtonElement) {
      if (submitter.disabled) return;
      const busy = submitter.dataset["busy"];
      if (busy !== undefined) {
        submitter.disabled = true;
        submitter.textContent = busy;
      }
    }
    void this.send({ form, submitter });
  }

  /**
   * `push`: a pressed link adds a history entry; Back and Forward do not. `label` is the
   * pressed link's `aria-label`, for links such as month arrows whose copy points elsewhere.
   */
  private async load(url: string, push: boolean, label?: string | null) {
    const answer = await this.fetchPage(url, {}, () => {
      window.location.assign(url);
    });
    if (answer === undefined) return;
    const { response, html } = answer;
    // A session that ended sends the login page: go there.
    if (
      response.redirected &&
      new URL(response.url).pathname !== new URL(url).pathname
    ) {
      window.location.assign(response.url);
      return;
    }
    if (!response.ok) {
      window.location.assign(url);
      return;
    }
    const fresh = this.swap(html);
    if (fresh === undefined) {
      window.location.assign(url);
      return;
    }
    if (push) window.history.pushState({ swap: true }, "", url);
    if (!push) return;
    // The pressed link is gone with the old block: its copy in the new one takes the focus.
    const path = new URL(url).pathname + new URL(url).search;
    const links = [...fresh.querySelectorAll<HTMLAnchorElement>(LINK)];
    const copy =
      links.find((link) => link.getAttribute("href") === path) ??
      links.find(
        (link) => label != null && link.getAttribute("aria-label") === label,
      );
    copy?.focus({ preventScroll: true });
  }

  /**
   * Any page the server answers is shown, a refusal included, as a reload would. A
   * redirect to this same page keeps its address without a new history entry.
   */
  private async send(sent: Sent) {
    const { url, init } = formRequest(sent);
    const answer = await this.fetchPage(url, init, () => {
      this.submitNatively(sent);
    });
    if (answer === undefined) return;
    const { response, html } = answer;
    const here = window.location.pathname;
    if (response.redirected && new URL(response.url).pathname !== here) {
      window.location.assign(response.url);
      return;
    }
    const fresh = this.swap(html);
    if (fresh === undefined) {
      window.location.assign(response.redirected ? response.url : here);
      return;
    }
    // An answer drawn in place drops the query, which described the previous answer.
    const address = response.redirected ? response.url : here;
    window.history.replaceState({ swap: true }, "", address);
    focusAnswer(sent, fresh);
  }

  /** The answer, or undefined when the request was cancelled or failed (`fail` ran). */
  private async fetchPage(url: string, init: RequestInit, fail: () => void) {
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    try {
      const response = await fetch(url, { ...init, signal: request.signal });
      const html = await response.text();
      if (this.request !== request) return;
      return { response, html };
    } catch (error) {
      if (request.signal.aborted) return;
      console.warn("Page swap failed", error);
      fail();
      return;
    }
  }

  private submitNatively({ form, submitter }: Sent) {
    if (submitter instanceof HTMLButtonElement) submitter.disabled = false;
    this.native = form;
    form.requestSubmit(submitter);
  }

  /**
   * Swaps in the `main` of a page, with its title, theme and language. A page of another
   * layout, such as the login page after a session ended, or in another language,
   * replaces the whole body. Returns the new `main`, or undefined when the page has none.
   */
  private swap(html: string): Element | undefined {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const fresh = doc.querySelector("main");
    const main = document.querySelector("main");
    if (fresh === null || main === null) return;
    const layout = (d: Document) => d.querySelector("header")?.className;
    // A new language also changes the top bar, so the whole body comes in.
    const lang = doc.documentElement.lang;
    if (
      layout(doc) === layout(document) &&
      lang === document.documentElement.lang
    ) {
      main.replaceWith(document.adoptNode(fresh));
    } else {
      document.body.replaceWith(document.adoptNode(doc.body));
    }
    document.title = doc.title;
    document.documentElement.lang = lang;
    const theme = doc.documentElement.dataset["theme"];
    if (theme === undefined) delete document.documentElement.dataset["theme"];
    else document.documentElement.dataset["theme"] = theme;
    const scheme = doc.querySelector('meta[name="color-scheme"]');
    const current = document.querySelector('meta[name="color-scheme"]');
    if (scheme !== null && current !== null) current.replaceWith(scheme);
    document.dispatchEvent(new Event(CHARTS_SWAPPED));
    return fresh;
  }
}

new PageSwap();
