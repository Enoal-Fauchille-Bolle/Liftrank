// Forms marked `data-marks` change what counts towards the ranking. Before saving, the
// script asks the server what the change would do and shows it in a window with
// « Annuler » and « Confirmer »; once confirmed, it saves and draws the page again in
// place. Without it, the server answers with a confirmation page holding the same text.

const FORM = "form[data-marks]";
/** Tells the chart script new charts are in, as `CHARTS_SWAPPED` in `chart.ts`. */
const CHARTS_SWAPPED = "charts-swapped";

/** The fields of a form as the browser would send them, with the button pressed. */
function fields(form: HTMLFormElement, submitter: HTMLElement | null) {
  const body = new URLSearchParams();
  for (const [name, value] of new FormData(form, submitter)) {
    if (typeof value === "string") body.append(name, value);
  }
  return body;
}

async function post(url: string, body: URLSearchParams) {
  const response = await fetch(url, {
    method: "POST",
    body,
    headers: { Accept: "text/html" },
  });
  if (!response.ok) throw new Error(String(response.status));
  return {
    response,
    page: new DOMParser().parseFromString(await response.text(), "text/html"),
  };
}

class MarksWindow {
  private readonly dialog: HTMLDialogElement;
  private readonly body: HTMLDivElement;
  private readonly cancel: HTMLButtonElement;
  private readonly confirm: HTMLButtonElement;
  private pending: { url: string; body: URLSearchParams } | undefined;

  constructor() {
    this.dialog = document.createElement("dialog");
    this.dialog.className = "mark-dialog";
    this.body = document.createElement("div");
    this.body.className = "mark-dialog-body";
    const actions = document.createElement("div");
    actions.className = "mark-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "button quiet";
    this.cancel = cancel;
    this.confirm = document.createElement("button");
    this.confirm.type = "button";
    this.confirm.className = "button";
    actions.append(cancel, this.confirm);
    this.dialog.append(this.body, actions);
    document.body.append(this.dialog);
    cancel.addEventListener("click", () => {
      this.dialog.close();
    });
    this.confirm.addEventListener("click", () => {
      void this.save();
    });
    document.addEventListener("submit", (event) => {
      this.onSubmit(event);
    });
  }

  private onSubmit(event: SubmitEvent) {
    if (event.defaultPrevented) return;
    if (!(event.target instanceof HTMLFormElement)) return;
    const form = event.target;
    if (!form.matches(FORM)) return;
    event.preventDefault();
    void this.ask(form, event.submitter);
  }

  /** Shows what the change would do; the confirmation page when anything fails. */
  private async ask(form: HTMLFormElement, submitter: HTMLElement | null) {
    const body = fields(form, submitter);
    try {
      const { page } = await post(form.action, body);
      const confirm = page.querySelector<HTMLFormElement>("form.mark-confirm");
      const title = page.querySelector("main h1");
      if (confirm === null || title === null) throw new Error("no preview");
      const preview = page.querySelector(".mark-preview");
      const nothing = preview === null;
      this.body.replaceChildren(
        title,
        ...(preview === null
          ? [...page.querySelectorAll("main > p")]
          : [preview]),
      );
      // The page's own labels, so the texts stay in the server's single file.
      const cancel = confirm.querySelector(".button.quiet");
      const button = confirm.querySelector<HTMLButtonElement>("button");
      this.cancel.textContent = cancel?.textContent ?? "";
      this.confirm.hidden = nothing;
      this.confirm.textContent = button?.textContent ?? "";
      this.pending = { url: confirm.action, body: fields(confirm, null) };
      this.dialog.showModal();
      this.dialog.scrollTop = 0;
    } catch {
      form.submit();
    }
  }

  /** Saves, then draws the page the server sends back in place of this one. */
  private async save() {
    const pending = this.pending;
    if (pending === undefined) return;
    this.confirm.disabled = true;
    try {
      const { response, page } = await post(pending.url, pending.body);
      const here = window.location.pathname;
      const main = page.querySelector("main");
      if (new URL(response.url).pathname !== here || main === null) {
        window.location.assign(response.url);
        return;
      }
      document.querySelector("main")?.replaceWith(main);
      document.dispatchEvent(new Event(CHARTS_SWAPPED));
      document.title = page.title;
      window.history.replaceState(window.history.state, "", response.url);
      this.dialog.close();
    } catch {
      window.location.reload();
    } finally {
      this.confirm.disabled = false;
    }
  }
}

/**
 * On the day page, switching a workout switches its sets: off with it, or back to what
 * they get when it counts. The hidden field of each set follows, so the server reads
 * these as following the workout, not as sets switched by hand.
 */
function followWorkout(event: Event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.name !== "workout-on") {
    return;
  }
  const workout = input.closest("[data-workout]");
  if (workout === null) return;
  for (const set of workout.querySelectorAll<HTMLInputElement>(
    'input[name="set-on"]',
  )) {
    const on = input.checked && set.dataset["followOn"] === "1";
    set.checked = on;
    const shown =
      set.parentElement?.querySelector<HTMLInputElement>('input[name="set"]');
    if (shown) shown.value = `${set.value}:${on ? "1" : "0"}`;
    set.closest("li")?.classList.toggle("off", !on);
  }
}

/** A set switched by hand is dimmed at once, as it will be once saved. */
function dimSet(event: Event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.name !== "set-on") return;
  input.closest("li")?.classList.toggle("off", !input.checked);
}

/**
 * On an exercise page the chart switch changes `?chart=` in place: the links and the
 * return address of the « Séances » edit mode follow it before they are used. It runs in
 * the capture phase, so before the scripts that load or send them.
 */
function keepChart() {
  const chart = new URLSearchParams(window.location.search).get("chart");
  const follow = (path: string) => {
    const url = new URL(path, window.location.href);
    if (chart === null) url.searchParams.delete("chart");
    else url.searchParams.set("chart", chart);
    return url.pathname + url.search;
  };
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    "a[data-keep-chart]",
  )) {
    link.setAttribute("href", follow(link.getAttribute("href") ?? ""));
  }
  for (const field of document.querySelectorAll<HTMLInputElement>(
    "input[data-keep-chart]",
  )) {
    field.value = follow(field.value);
  }
}

new MarksWindow();
document.addEventListener("change", followWorkout);
document.addEventListener("change", dimSet);
document.addEventListener("click", keepChart, true);
document.addEventListener("submit", keepChart, true);
