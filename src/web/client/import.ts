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

// A form marked `data-pick` keeps the files of every pick and drop in its file field,
// so files from several folders go in one upload. The reference tiles of its card show
// which files are picked, and their ✕ takes one out. A file whose name has no tile is
// left out and named under the drop area. A form marked `data-pick="one"` keeps the
// last file only, of any name, and shows it under its drop area. Without this script,
// the field is the browser's own.

const PICK = "form[data-pick]";

/** Picked files by name, per field: a new pick of the same name replaces the old one. */
const picks = new WeakMap<HTMLInputElement, Map<string, File>>();

// The style shows the button and the drop area in place of the browser's field.
document.documentElement.dataset["pick"] = "";

function parts(form: HTMLFormElement) {
  const input = form.querySelector<HTMLInputElement>("input[type=file]");
  const card = form.closest(".form-card");
  if (input === null || card === null) return undefined;
  return { input, card };
}

function show(element: Element | null, shown: boolean) {
  if (element instanceof HTMLElement) element.hidden = !shown;
}

/** Puts the picked files in the field and shows them on the tiles and the button. */
function render(form: HTMLFormElement, unknown: readonly string[]) {
  const found = parts(form);
  if (found === undefined) return;
  const { input, card } = found;
  const files = picks.get(input) ?? new Map<string, File>();
  const transfer = new DataTransfer();
  for (const file of files.values()) transfer.items.add(file);
  input.files = transfer.files;

  for (const tile of card.querySelectorAll<HTMLElement>("[data-file]")) {
    const picked = files.has(tile.dataset["file"] ?? "");
    tile.classList.toggle("picked", picked);
    show(tile.querySelector("[data-picked]"), picked);
    show(tile.querySelector("[data-waiting]"), picked);
    show(tile.querySelector("[data-take-out]"), picked);
    for (const status of tile.querySelectorAll("[data-status]")) {
      show(status, !picked);
    }
  }

  const button = form.querySelector<HTMLButtonElement>("button[type=submit]");
  // Only a button with count labels changes; the sessions button keeps its own.
  if (button !== null && "one" in button.dataset) {
    // The label of an empty pick, kept from the page.
    if (!("label" in button.dataset))
      button.dataset["label"] = button.textContent;
    const { one, many, label } = button.dataset;
    button.textContent =
      files.size === 0
        ? (label ?? "")
        : files.size === 1
          ? (one ?? "")
          : (many ?? "").replace("{n}", String(files.size));
  }

  const chosen = form.querySelector<HTMLElement>("[data-picked-file]");
  if (chosen !== null) {
    const [file] = files.values();
    chosen.hidden = file === undefined;
    const name = chosen.querySelector("code");
    if (name !== null) name.textContent = file?.name ?? "";
    chosen
      .querySelector("[data-take-out]")
      ?.setAttribute(
        "aria-label",
        (chosen.dataset["pickedFile"] ?? "").replace(
          "{name}",
          file?.name ?? "",
        ),
      );
  }

  const warning = form.querySelector<HTMLElement>("[data-unknown]");
  const line = warning?.querySelector("span");
  if (warning && line) {
    if (unknown.length > 0) {
      line.textContent = (warning.dataset["unknown"] ?? "").replace(
        "{names}",
        unknown.join(", "),
      );
      warning.hidden = false;
    }
  }
}

function add(form: HTMLFormElement, added: readonly File[]) {
  const found = parts(form);
  if (found === undefined) return;
  const { input, card } = found;
  const known = new Set(
    [...card.querySelectorAll<HTMLElement>("[data-file]")].map(
      (tile) => tile.dataset["file"],
    ),
  );
  const unknown: string[] = [];
  if (form.dataset["pick"] === "one") {
    const last = added.at(-1);
    if (last !== undefined) picks.set(input, new Map([[last.name, last]]));
    render(form, unknown);
    return;
  }
  const files = picks.get(input) ?? new Map<string, File>();
  for (const file of added) {
    if (known.has(file.name)) files.set(file.name, file);
    else unknown.push(file.name);
  }
  picks.set(input, files);
  render(form, unknown);
}

function pickForm(target: EventTarget | null) {
  if (!(target instanceof Element)) return null;
  return (
    target.closest<HTMLFormElement>(PICK) ??
    target.closest(".form-card")?.querySelector<HTMLFormElement>(PICK) ??
    null
  );
}

document.addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== "file") return;
  const form = input.closest<HTMLFormElement>(PICK);
  if (form === null) return;
  // The field now holds this pick alone: add it to the earlier ones.
  add(form, [...(input.files ?? [])]);
});

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const choose = event.target.closest("[data-choose]");
  const takeOut = event.target.closest<HTMLElement>("[data-take-out]");
  const form = pickForm(event.target);
  if (form === null) return;
  if (choose !== null) {
    parts(form)?.input.click();
  } else if (takeOut !== null) {
    const name = takeOut.dataset["takeOut"] ?? "";
    // The ✕ of the warning dismisses it; the ✕ of a tile takes its file out.
    if (name === "") {
      show(takeOut.closest("[data-unknown]"), false);
      return;
    }
    const found = parts(form);
    if (found === undefined) return;
    // `*` takes out every file: the sessions file has no tile name.
    if (name === "*") picks.get(found.input)?.clear();
    else picks.get(found.input)?.delete(name);
    render(form, []);
    // The ✕ is hidden now: keep the focus in the form.
    form.querySelector<HTMLElement>("[data-choose]")?.focus();
  }
});

function dropArea(event: DragEvent) {
  return event.target instanceof Element
    ? event.target.closest<HTMLElement>("[data-drop]")
    : null;
}

for (const type of ["dragenter", "dragover"] as const) {
  document.addEventListener(type, (event) => {
    const area = dropArea(event);
    if (area === null) return;
    event.preventDefault();
    area.classList.add("over");
  });
}
document.addEventListener("dragleave", (event) => {
  const area = dropArea(event);
  if (area !== null && !area.contains(event.relatedTarget as Node | null)) {
    area.classList.remove("over");
  }
});
document.addEventListener("drop", (event) => {
  const area = dropArea(event);
  if (area === null) return;
  event.preventDefault();
  area.classList.remove("over");
  const form = area.closest<HTMLFormElement>(PICK);
  if (form !== null) add(form, [...(event.dataTransfer?.files ?? [])]);
});
