// Live results for the calculator: each change sends the form in the background and
// swaps in the calculator block of the page the server returns. The form works the
// same without it, one press of the button at a time. It also runs the − and + buttons of the fields.

/** Pause after the last key before the form is sent, in milliseconds. */
const TYPING_PAUSE = 250;
const GRID = ".calc-grid";
const FORM = "form.calc-form";
/** The form of the button that fills the calculator with the best set again. */
const RESTORE_FORM = "form#calc-restore";
/** The error block of the form, as `ERROR_ID` in `pages/fields.ts`. */
const ERROR_ID = "form-error";
/** A held − or + repeats after this pause, then once per interval, in milliseconds. */
const REPEAT_DELAY = 500;
const REPEAT_INTERVAL = 100;
const STEPPER = ".stepper";
/** Tells the chart script a new chart is in, as `CHARTS_SWAPPED` in `chart.ts`. */
const CHARTS_SWAPPED = "charts-swapped";

/**
 * Live changes keep the last result while a value is half typed or out of range; commits
 * show errors and have the server set an out-of-range value back to its limit.
 */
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

  constructor(
    form: HTMLFormElement,
    private readonly swapped: () => void,
  ) {
    this.shown = query(form);
    // The result follows the form, so the submit button is hidden; Enter still sends it.
    document.documentElement.classList.add("live-calc");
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
      const restore = event.target.matches(RESTORE_FORM);
      if (!restore && !event.target.matches(FORM)) return;
      event.preventDefault();
      // A row of the tiers sends the form with its index, which fills the field.
      const button = event.submitter;
      const tier =
        button instanceof HTMLButtonElement && button.name === "tier"
          ? button.value
          : undefined;
      void this.send("commit", true, restore, tier);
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

  /**
   * `submitted`: the button or Enter, which falls back to loading the page on failure.
   * `restore`: the button that fills the form with the best set again.
   * `tier`: the index of the pressed row of the tiers, whose value fills its field.
   */
  private async send(
    trigger: Trigger,
    submitted = false,
    restore = false,
    tier?: string,
  ) {
    window.clearTimeout(this.timer);
    const form = currentForm();
    if (form === null) return;
    const sent = query(form);
    if (sent === this.shown && !submitted) return;
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    // A live request keeps an out-of-range value, so the result dims; a commit sets it back.
    const url = `${form.action}?${sent}${trigger === "live" ? "&live=1" : ""}${restore ? "&restore=1" : ""}${tier === undefined ? "" : `&tier=${encodeURIComponent(tier)}`}`;
    // form.submit() would leave out the pressed button, so a failed restore or row loads its address.
    const fallBack = () => {
      if (restore || tier !== undefined) window.location.assign(url);
      else if (submitted) form.submit();
    };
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
      fallBack();
      console.warn("Calculator update failed", error);
      return;
    }
    // A key pressed while the request was out: the next request will follow it.
    if (this.request !== request || query(form) !== sent) return;
    const doc = new DOMParser().parseFromString(html, "text/html");
    const fresh = doc.querySelector(GRID);
    const grid = document.querySelector(GRID);
    if (fresh === null || grid === null) {
      fallBack();
      return;
    }
    if (trigger === "live" && doc.getElementById(ERROR_ID) !== null) {
      // Half typed, such as "82," or a cleared field: dim the last result, no alert yet.
      grid.querySelector(".calc-output")?.classList.add("stale");
      return;
    }
    const focus = focusState(grid);
    grid.replaceWith(document.adoptNode(fresh));
    this.swapped();
    document.dispatchEvent(new Event(CHARTS_SWAPPED));
    restoreFocus(focus);
    // The pressed button is gone with the old block. The exercise list takes the focus:
    // a text field would open the phone's keyboard.
    if (restore) {
      fresh
        .querySelector<HTMLElement>("#calc-exercise")
        ?.focus({ preventScroll: true });
    }
    announce(fresh);
    const shown = currentForm();
    if (shown === null) return;
    this.shown = query(shown);
    // Reloading the page or sharing its address gives the same result.
    window.history.replaceState(null, "", `${shown.action}?${this.shown}`);
  }
}

/** "82,5" as well as "82.5", as the server reads it; undefined for anything else. */
function parseNumber(raw: string): number | undefined {
  const text = raw.trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : undefined;
}

type Direction = 1 | -1;

/** The field of a − or + button and the rules its stepper carries. */
function stepperOf(button: Element) {
  const box = button.closest<HTMLElement>(STEPPER);
  const input = box?.querySelector("input");
  if (box == null || input == null) return;
  const { step, min, max, empty } = box.dataset;
  return {
    input,
    step: Number(step),
    min: Number(min),
    max: Number(max),
    empty: empty === undefined ? undefined : Number(empty),
  };
}

/**
 * The field's text after one press, or undefined when the press does nothing: a limit reached, text
 * that is not a number, or − on an empty field. An empty field starts from its lowest value, an empty
 * effort from RIR 0 or RPE 10. The step is added to the value as typed, so 82.3 becomes 83.3.
 */
function next(
  stepper: NonNullable<ReturnType<typeof stepperOf>>,
  direction: Direction,
) {
  const { input, step, min, max, empty } = stepper;
  let value: number;
  if (input.value.trim() === "") {
    if (empty === undefined) {
      return direction === 1 ? String(Math.max(min, step)) : undefined;
    }
    value = empty;
  } else {
    const typed = parseNumber(input.value);
    if (typed === undefined) return undefined;
    value = typed;
  }
  if (direction === 1 ? value >= max : value <= min) return undefined;
  const moved = Math.round((value + direction * step) * 100) / 100;
  return String(Math.min(max, Math.max(min, moved)));
}

const directionOf = (button: Element): Direction =>
  button.classList.contains("step-down") ? -1 : 1;

function buttonOf(target: EventTarget | null): HTMLButtonElement | undefined {
  if (!(target instanceof Element)) return;
  const button = target.closest<HTMLButtonElement>(`${STEPPER} button`);
  return button ?? undefined;
}

/**
 * The − and + buttons of the fields. A held button repeats, and the result is asked for once at
 * release, so the live update cannot replace the button under the finger. The state is kept by
 * button id, because each update replaces the whole form.
 */
class Steppers {
  private timer: number | undefined;
  /** The id of the held button, while it is held. */
  private held: string | undefined;
  private changed = false;

  constructor() {
    document.documentElement.classList.add("steppers");
    document.addEventListener("pointerdown", (event) => {
      const button = buttonOf(event.target);
      if (button === undefined || event.button !== 0 || button.disabled) return;
      this.hold(button.id);
    });
    for (const type of ["pointerup", "pointercancel"]) {
      document.addEventListener(type, () => {
        this.release();
      });
    }
    document.addEventListener("pointerout", (event) => {
      if (buttonOf(event.target)?.id === this.held) this.release();
    });
    window.addEventListener("blur", () => {
      this.release();
    });
    // Enter or Space on a focused button: one step, sent at once.
    document.addEventListener("click", (event) => {
      const button = buttonOf(event.target);
      if (button !== undefined && event.detail === 0 && this.press(button.id)) {
        this.send(button.id);
      }
    });
    document.addEventListener("input", (event) => {
      if (event.target instanceof Element && event.target.closest(STEPPER)) {
        this.refresh();
      }
    });
    this.refresh();
  }

  /** Greys each button whose press would do nothing. */
  refresh() {
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      `${STEPPER} button`,
    )) {
      const stepper = stepperOf(button);
      button.disabled =
        stepper === undefined ||
        next(stepper, directionOf(button)) === undefined;
    }
  }

  private hold(id: string) {
    this.release();
    if (!this.press(id)) return;
    this.held = id;
    this.changed = true;
    this.timer = window.setTimeout(() => {
      this.repeat(id);
    }, REPEAT_DELAY);
  }

  private repeat(id: string) {
    // At a limit the button is disabled and may get no pointerup: send now.
    if (!this.press(id)) {
      this.release();
      return;
    }
    this.timer = window.setTimeout(() => {
      this.repeat(id);
    }, REPEAT_INTERVAL);
  }

  private release() {
    window.clearTimeout(this.timer);
    const id = this.held;
    this.held = undefined;
    if (id !== undefined && this.changed) this.send(id);
    this.changed = false;
  }

  /** One step of the button with this id; false when it does nothing. */
  private press(id: string): boolean {
    const button = document.getElementById(id);
    const stepper = button === null ? undefined : stepperOf(button);
    if (button === null || stepper === undefined) return false;
    const value = next(stepper, directionOf(button));
    if (value === undefined) return false;
    stepper.input.value = value;
    this.refresh();
    return true;
  }

  /** Tells the live calculator, as typing would. */
  private send(id: string) {
    const button = document.getElementById(id);
    const input = button === null ? undefined : stepperOf(button)?.input;
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

const form = currentForm();
if (form !== null) {
  const steppers = new Steppers();
  new LiveCalculator(form, () => {
    steppers.refresh();
  });
}
