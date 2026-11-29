// The « Annuler » button of a folded line of the account card empties its form and folds
// the line again. The page hides it, and this script shows it, so a browser without the
// script never shows a button that does nothing; the line still folds from its heading.
// The listener sits on the document, so lines swapped in after a form work too.

document.documentElement.dataset["fold"] = "";

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button[data-fold]");
  const details = button?.closest("details");
  if (details === null || details === undefined) return;
  button?.closest("form")?.reset();
  details.open = false;
  details.querySelector("summary")?.focus();
});
