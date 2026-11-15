// A form marked `data-check` first asks the server what its files would change, which
// stores nothing. When the answer holds the check dialog, it opens over the page and
// the files are sent only once the person confirms; otherwise they are sent at once.
// swap.js then sends them in the background, as for any other form. Without this
// script, the server refuses to replace a weight until the box of the form is ticked.

const FORM = "form[data-check]";
const DIALOG = "import-check";

/** Forms whose next submit goes through: checked, and confirmed when needed. */
const cleared = new WeakSet<HTMLFormElement>();

function submitButton(submitter: HTMLElement | null) {
  return submitter instanceof HTMLButtonElement ? submitter : undefined;
}

function send(
  form: HTMLFormElement,
  button: HTMLButtonElement | undefined,
  replace: boolean,
) {
  form.querySelector("input[data-confirm]")?.remove();
  if (replace) {
    const field = document.createElement("input");
    field.type = "hidden";
    field.name = "confirm";
    field.value = "1";
    field.dataset["confirm"] = "";
    form.append(field);
  }
  cleared.add(form);
  form.requestSubmit(button);
}

/** The check dialog of the server's answer, or undefined when nothing needs asking. */
async function askServer(
  form: HTMLFormElement,
): Promise<HTMLDialogElement | undefined> {
  const data = new FormData(form);
  data.set("check", "1");
  try {
    const response = await fetch(form.action, {
      method: "POST",
      body: data,
      headers: { Accept: "text/html" },
    });
    const doc = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    const dialog = doc.getElementById(DIALOG);
    return dialog instanceof HTMLDialogElement ? dialog : undefined;
  } catch (error) {
    // The import itself reports what went wrong, and refuses a replacement unconfirmed.
    console.warn("Import check failed", error);
    return undefined;
  }
}

async function check(
  form: HTMLFormElement,
  button: HTMLButtonElement | undefined,
) {
  const label = button?.textContent ?? "";
  const busy = button?.dataset["busy"];
  if (button !== undefined) {
    button.disabled = true;
    if (busy !== undefined) button.textContent = busy;
  }
  const fresh = await askServer(form);
  if (button !== undefined) {
    button.disabled = false;
    button.textContent = label;
  }
  if (fresh === undefined) {
    send(form, button, false);
    return;
  }
  document.getElementById(DIALOG)?.remove();
  const dialog = document.adoptNode(fresh);
  document.body.append(dialog);
  dialog.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const action =
      event.target.closest<HTMLElement>("[data-action]")?.dataset["action"];
    if (action === "confirm") dialog.close("confirm");
    if (action === "cancel") dialog.close();
  });
  // Escape closes it too, as a cancel.
  dialog.addEventListener(
    "close",
    () => {
      const confirmed = dialog.returnValue === "confirm";
      dialog.remove();
      if (confirmed) send(form, button, true);
      else button?.focus();
    },
    { once: true },
  );
  dialog.showModal();
}

document.addEventListener("submit", (event) => {
  if (event.defaultPrevented) return;
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.matches(FORM)) return;
  if (cleared.has(form)) {
    cleared.delete(form);
    return;
  }
  event.preventDefault();
  void check(form, submitButton(event.submitter));
});
