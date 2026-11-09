// Live results for the calculator: each change sends the form in the background and
// swaps in the calculator block of the page the server returns. The form works the
// same without it, one press of the button at a time.

/** Pause after the last key before the form is sent, in milliseconds. */
const TYPING_PAUSE = 250;
const GRID = ".calc-grid";
const FORM = "form.calc-form";
/** The error block of the form, as `ERROR_ID` in `pages/fields.ts`. */
const ERROR_ID = "form-error";

/** Live changes keep the last result while a value is half typed; commits show errors. */
type Trigger = "live" | "commit";

const currentForm = () => document.querySelector<HTMLFormElement>(FORM);

/** The query the form sends, as the browser would build it. */
function query(form: HTMLFormElement): string {
  const params = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string") params.append(name, value);
  }
  return params.toString();
}

/** How to find the focused field again in the new block, and where its caret was. */
function focusState(grid: Element) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !grid.contains(active)) return;
  const selector =
    active instanceof HTMLInputElement && active.type === "radio"
      ? `input[name="${active.name}"][value="${active.value}"]`
      : active.id === ""
        ? undefined
        : `#${CSS.escape(active.id)}`;
  if (selector === undefined) return;
  const text = active instanceof HTMLInputElement && active.type === "text";
  return {
    selector,
    value: text ? active.value : undefined,
    start: text ? active.selectionStart : null,
    end: text ? active.selectionEnd : null,
  };
}

function restoreFocus(state: ReturnType<typeof focusState>) {
  if (state === undefined) return;
  const target = document.querySelector<HTMLElement>(state.selector);
  if (target === null) return;
  target.focus({ preventScroll: true });
  if (
    target instanceof HTMLInputElement &&
    target.value === state.value &&
    state.start !== null &&
    state.end !== null
  ) {
    target.setSelectionRange(state.start, state.end);
  }
}

/** Reads the new result aloud: the block itself is replaced, so it cannot announce it. */
function announce(grid: Element) {
  const status = document.getElementById("calc-status");
  if (status === null) return;
  const parts = [".rank-name", ".score"].map(
    (selector) => grid.querySelector(selector)?.textContent.trim() ?? "",
  );
  status.textContent = parts.filter((p) => p !== "").join(", ");
}

class LiveCalculator {
  private timer: number | undefined;
  private request: AbortController | undefined;
  /** The query of the block on screen, so an unchanged form sends nothing. */
  private shown: string;

  constructor(form: HTMLFormElement) {
    this.shown = query(form);
    document.addEventListener("input", (event) => {
      if (this.isField(event.target)) this.schedule();
    });
    document.addEventListener("change", (event) => {
      if (event.target instanceof Element && event.target.closest(FORM)) {
        void this.send("commit");
      }
    });
    document.addEventListener("submit", (event) => {
      if (!(event.target instanceof HTMLFormElement)) return;
      if (!event.target.matches(FORM)) return;
      event.preventDefault();
      void this.send("commit", true);
    });
  }

  private isField(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLInputElement &&
      target.type === "text" &&
      target.closest(FORM) !== null
    );
  }

  private schedule() {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.send("live"), TYPING_PAUSE);
  }

  /** `submitted`: the button or Enter, which falls back to loading the page on failure. */
  private async send(trigger: Trigger, submitted = false) {
    window.clearTimeout(this.timer);
    const form = currentForm();
    if (form === null) return;
    const sent = query(form);
    if (sent === this.shown && !submitted) return;
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    const url = `${form.action}?${sent}`;
    let html: string;
    try {
      const response = await fetch(url, {
        signal: request.signal,
        headers: { Accept: "text/html" },
      });
      // A session that ended sends the login page: go there.
      if (
        response.redirected &&
        !new URL(response.url).pathname.startsWith("/calculator")
      ) {
        window.location.assign(response.url);
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
      html = await response.text();
    } catch (error) {
      if (request.signal.aborted) return;
      if (submitted) form.submit();
      console.warn("Calculator update failed", error);
      return;
    }
    // A key pressed while the request was out: the next request will follow it.
    if (this.request !== request || query(form) !== sent) return;
    const doc = new DOMParser().parseFromString(html, "text/html");
    const fresh = doc.querySelector(GRID);
    const grid = document.querySelector(GRID);
    if (fresh === null || grid === null) {
      if (submitted) form.submit();
      return;
    }
    if (trigger === "live" && doc.getElementById(ERROR_ID) !== null) {
      // Half typed, such as "82," or a cleared field: dim the last result, no alert yet.
      grid.querySelector(".calc-output")?.classList.add("stale");
      return;
    }
    const focus = focusState(grid);
    grid.replaceWith(document.adoptNode(fresh));
    restoreFocus(focus);
    announce(fresh);
    const shown = currentForm();
    if (shown === null) return;
    this.shown = query(shown);
    // Reloading the page or sharing its address gives the same result.
    window.history.replaceState(null, "", `${shown.action}?${this.shown}`);
  }
}

const form = currentForm();
if (form !== null) new LiveCalculator(form);
