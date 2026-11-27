// The export page and its printable page. A muscle's box ticks or unticks all its
// exercises and shows when only some are kept. On sending, the address lists the
// exercises left out rather than those kept, and drops the empty fields, so it stays
// short. Without this script the form still works: it sends the exercises kept.

const form = document.querySelector<HTMLFormElement>("form[data-export]");

const members = (group: string) =>
  form === null
    ? []
    : [...form.querySelectorAll<HTMLInputElement>(`input[data-in="${group}"]`)];

/** Ticked when every exercise is kept, half-ticked when only some are. */
function sync(box: HTMLInputElement) {
  const list = members(box.dataset.group ?? "");
  const kept = list.filter((input) => input.checked).length;
  box.checked = kept === list.length;
  box.indeterminate = kept > 0 && kept < list.length;
}

if (form !== null) {
  const groups = [
    ...form.querySelectorAll<HTMLInputElement>("input[data-group]"),
  ];
  groups.forEach(sync);

  form.addEventListener("change", (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const { group } = input.dataset;
    if (group !== undefined) {
      for (const member of members(group)) member.checked = input.checked;
      input.indeterminate = false;
      return;
    }
    const owner = groups.find((g) => g.dataset.group === input.dataset.in);
    if (owner !== undefined) sync(owner);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const custom = data.get("period") === "custom";
    const params = new URLSearchParams();
    for (const [name, value] of data) {
      if (typeof value !== "string" || name === "ex") continue;
      if ((name === "from" || name === "to") && (!custom || value === "")) {
        continue;
      }
      if (name === "name" && value.trim() === "") continue;
      params.append(name, value);
    }
    for (const input of form.querySelectorAll<HTMLInputElement>(
      'input[name="ex"]',
    )) {
      if (!input.checked) params.append("skip", input.value);
    }
    window.location.assign(`${form.action}?${params.toString()}`);
  });
}

// The printable page: its button opens the browser's print window, where the PDF is saved.
document.querySelector("button[data-print]")?.addEventListener("click", () => {
  window.print();
});
