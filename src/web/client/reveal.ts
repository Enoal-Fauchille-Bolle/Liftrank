// The eye of a password or key field shows what is typed in it, and hides it again. The
// page hides the eye, and this script shows it, so a browser without the script never
// shows a button that does nothing. The listeners sit on the document, so fields swapped
// in after a form work too.

document.documentElement.dataset["reveal"] = "";

function show(button: Element, shown: boolean) {
  const input = button.parentElement?.querySelector("input");
  if (input === null || input === undefined) return;
  input.type = shown ? "text" : "password";
  button.setAttribute("aria-pressed", String(shown));
}

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button.reveal");
  if (button === null) return;
  show(button, button.getAttribute("aria-pressed") !== "true");
});

// Sent as a password again, or the browser could keep it among the texts it suggests.
// An emptied form starts hidden too. Before the scripts that send the form themselves.
for (const type of ["submit", "reset"]) {
  document.addEventListener(
    type,
    (event) => {
      if (!(event.target instanceof HTMLFormElement)) return;
      for (const button of event.target.querySelectorAll("button.reveal")) {
        show(button, false);
      }
    },
    { capture: true },
  );
}
