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
