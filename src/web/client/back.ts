// A link marked `data-back` returns to the previous page the way the browser's Back
// button does, so that page comes back at the same scroll position. When the previous
// page is not on this site (a link opened in a new tab, an address typed), or without
// this script, the link loads its own address instead.

const LINK = "a[data-back]";

/** Whether the page before this one in the tab belongs to this site. */
function previousIsHere(): boolean {
  if (window.history.length < 2 || document.referrer === "") return false;
  try {
    return new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

document.addEventListener("click", (event) => {
  // A new tab or window, or a click another script handled: the browser does it.
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  if (!(event.target instanceof Element)) return;
  if (event.target.closest(LINK) === null || !previousIsHere()) return;
  event.preventDefault();
  window.history.back();
});
