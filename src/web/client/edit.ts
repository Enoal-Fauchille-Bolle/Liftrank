// Forms marked `data-edit-check` may need a confirmation before saving (a rename that
// moves what uses the row, a delete). The script first sends the fields with `check=1`:
// the server answers with the confirmation page, shown here in a window, or with 204
// when none is needed, and the form is then sent as usual. Without the script, the
// server answers with the confirmation page itself.

const FORM = "form[data-edit-check]";
/** The confirmation form on the server's page: hidden fields and its buttons. */
const CONFIRM = "form.edit-confirm";

/** The fields of a form as the browser would send them, with the button pressed. */
function fields(form: HTMLFormElement, submitter: HTMLElement | null) {
  const body = new URLSearchParams();
  for (const [name, value] of new FormData(form, submitter)) {
    if (typeof value === "string") body.append(name, value);
  }
  return body;
}

class ConfirmWindow {
  private readonly dialog: HTMLDialogElement;
  /** A form sent on after the check found nothing to confirm. */
  private readonly passing = new WeakSet<HTMLFormElement>();

  constructor() {
    this.dialog = document.createElement("dialog");
    this.dialog.className = "mark-dialog";
    document.body.append(this.dialog);
    document.addEventListener("submit", (event) => {
      this.onSubmit(event);
    });
  }

  private onSubmit(event: SubmitEvent) {
    if (event.defaultPrevented) return;
    if (!(event.target instanceof HTMLFormElement)) return;
    const form = event.target;
    if (!form.matches(FORM)) return;
    if (this.passing.has(form)) {
      this.passing.delete(form);
      return;
    }
    const submitter = event.submitter;
    event.preventDefault();
    void this.check(form, submitter);
  }

  /** Asks the server; sends the form as usual unless it answers with a confirmation. */
  private async check(form: HTMLFormElement, submitter: HTMLElement | null) {
    const body = fields(form, submitter);
    body.set("check", "1");
    try {
      const response = await fetch(form.action, {
        method: "POST",
        body,
        headers: { Accept: "text/html" },
      });
      if (response.ok && response.status !== 204) {
        const page = new DOMParser().parseFromString(
          await response.text(),
          "text/html",
        );
        if (this.show(page)) return;
      }
    } catch {
      // Sent as usual below: the server answers with a page either way.
    }
    this.passing.add(form);
    form.requestSubmit(submitter);
  }

  /** The page's title, text and confirmation form in the window; false if missing. */
  private show(page: Document) {
    const confirm = page.querySelector<HTMLFormElement>(CONFIRM);
    const title = page.querySelector("main h1");
    if (confirm === null || title === null) return false;
    const text = [...page.querySelectorAll("main > p, main > ul")];
    // « Annuler » closes the window and keeps what was typed in the form.
    const cancel = confirm.querySelector("a.button");
    if (cancel !== null) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = cancel.className;
      button.textContent = cancel.textContent;
      button.addEventListener("click", () => {
        this.dialog.close();
      });
      cancel.replaceWith(button);
    }
    this.dialog.replaceChildren(title, ...text, confirm);
    this.dialog.showModal();
    this.dialog.scrollTop = 0;
    return true;
  }
}

new ConfirmWindow();

// « + Ajouter un rang » and « + Ajouter un niveau » add an empty field in place,
// numbered after the last one.
// Without the script, the server sends the page back with one more field.
document.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const button = target.closest<HTMLButtonElement>("button[data-add-field]");
  const list = document.getElementById(button?.dataset["addField"] ?? "");
  const last = list?.lastElementChild;
  if (!button || !list || !(last instanceof HTMLElement)) return;
  event.preventDefault();
  const copy = last.cloneNode(true) as HTMLElement;
  const n = list.children.length;
  const id = `${list.id.replace(/s$/, "")}-${String(n)}`;
  const input = copy.querySelector("input");
  const label = copy.querySelector("label");
  if (!input || !label) return;
  input.id = id;
  input.value = "";
  input.removeAttribute("aria-invalid");
  label.htmlFor = id;
  // `data-skip` counts leading fields left out of the numbering, such as « Zéro ».
  const skip = Number(button.dataset["skip"] ?? "0");
  label.textContent = (button.dataset["label"] ?? "#").replace(
    "#",
    String(n + 1 - skip),
  );
  list.append(copy);
  input.focus();
});

// The rank form's preview follows the name, colour and dots as they are typed. It draws
// like `Emblem` in `src/web/pages/emblem.tsx`, which the server uses for the first view.
const SVG = "http://www.w3.org/2000/svg";
const HEX = /^#[0-9a-fA-F]{6}$/;

/** WCAG relative luminance, as `luminance` in `emblem.tsx`. */
function luminance(color: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Up to 3 dots in an arc at the top, more in a full ring, as `dotPositions`. */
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

function updatePreview(form: HTMLFormElement) {
  const preview = form.querySelector<HTMLElement>(".rank-preview");
  const svg = preview?.querySelector("svg");
  if (preview == null || svg == null) return;
  const data = new FormData(form);
  const read = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  const name = read("name").trim() || read("original");
  let color = read("color");
  if (color === "other") color = read("otherColor");
  if (!HEX.test(color)) color = preview.dataset["neutral"] ?? "#8a9099";
  const trailing = /(\d+)$/.exec(name)?.[1];
  const auto = trailing === undefined ? 0 : Math.min(Number(trailing), 12);
  const autoOption = form.querySelector<HTMLOptionElement>("option[data-auto]");
  if (autoOption !== null) {
    autoOption.textContent = (autoOption.dataset["auto"] ?? "#").replace(
      "#",
      String(auto),
    );
  }
  const dots = read("dots") === "" ? auto : Number(read("dots"));
  svg.querySelector("circle")?.setAttribute("fill", color);
  for (const dot of svg.querySelectorAll("circle.dot")) dot.remove();
  const fill = luminance(color) > 0.35 ? "#1b1d20" : "#ffffff";
  for (const { x, y } of dotPositions(dots)) {
    const dot = document.createElementNS(SVG, "circle");
    dot.setAttribute("class", "dot");
    dot.setAttribute("cx", String(x));
    dot.setAttribute("cy", String(y));
    dot.setAttribute("r", "2.8");
    dot.setAttribute("fill", fill);
    dot.setAttribute("fill-opacity", ".9");
    svg.append(dot);
  }
  const label = preview.querySelector("strong");
  if (label !== null) label.textContent = name;
}

for (const type of ["input", "change"]) {
  document.addEventListener(type, (event) => {
    if (!(event.target instanceof Element)) return;
    const form = event.target.closest<HTMLFormElement>("form[data-rank-form]");
    if (form !== null) updatePreview(form);
  });
}
