// A device line whose name leaves part of the browser's text unread shows that text in
// a box: on mouse hover, on keyboard focus, and on tap or click until a tap elsewhere or
// Escape. The listeners sit on the document, so lines swapped in after a form work too.

const LABEL = ".device-label";

/** The box opened by a tap or click, which stays open when the pointer leaves. */
let pinned: Element | null = null;

const labelOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest(LABEL) : null;

function show(label: Element, open: boolean) {
  const id = label.getAttribute("aria-describedby");
  const tip = id === null ? null : document.getElementById(id);
  if (tip !== null) tip.hidden = !open;
}

function closeAll() {
  for (const label of document.querySelectorAll(LABEL)) show(label, false);
  pinned = null;
}

// The box replaces the browser's own tooltip, kept in the page for when this script
// does not run.
const takeTitle = (label: Element) => {
  label.removeAttribute("title");
};

document.addEventListener("pointerover", (event) => {
  const label = labelOf(event.target);
  if (label === null) return;
  takeTitle(label);
  if (event.pointerType === "mouse") show(label, true);
});

document.addEventListener("pointerout", (event) => {
  const label = labelOf(event.target);
  if (label === null || event.pointerType !== "mouse") return;
  if (label !== pinned && document.activeElement !== label) show(label, false);
});

document.addEventListener("focusin", (event) => {
  const label = labelOf(event.target);
  if (label === null) return;
  takeTitle(label);
  show(label, true);
});

document.addEventListener("focusout", (event) => {
  const label = labelOf(event.target);
  if (label !== null && label !== pinned) show(label, false);
});

document.addEventListener("click", (event) => {
  const label = labelOf(event.target);
  if (label === null) return;
  const wasPinned = pinned === label;
  closeAll();
  if (!wasPinned) {
    pinned = label;
    show(label, true);
  }
});

// A tap elsewhere closes the box; `pointerdown` fires where Safari sends no click.
document.addEventListener("pointerdown", (event) => {
  if (pinned !== null && labelOf(event.target) === null) closeAll();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeAll();
});
