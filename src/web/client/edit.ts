// Forms marked `data-edit-check` may need a confirmation before saving (a rename that
// moves what uses the row). The script first sends the fields with `check=1`: the server
// answers with the confirmation page, shown here in a window, or with 204 when none is
// needed, and the form is then sent as usual. Without the script, the server answers
// with the confirmation page itself.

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
    // Only « Enregistrer » can need a confirmation.
    const submitter = event.submitter;
    if (submitter instanceof HTMLButtonElement && submitter.value !== "save") {
      return;
    }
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
