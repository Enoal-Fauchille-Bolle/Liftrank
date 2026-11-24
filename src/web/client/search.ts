// The exercise search of the « Classement » page. The server writes every exercise line,
// hidden; this script shows the field and, on each key, the lines whose name holds every
// word typed, accents and case aside, and the cross that empties the field once something
// is typed. Without it the field stays hidden.

/** Lower case, accents dropped: « Développé » reads as « developpe ». */
const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

class ExerciseSearch {
  private readonly lines: { item: HTMLElement; name: string }[];

  constructor(
    private readonly root: HTMLElement,
    private readonly input: HTMLInputElement,
    private readonly status: HTMLElement,
    private readonly list: HTMLElement,
    private readonly clear: HTMLButtonElement,
  ) {
    this.lines = [...list.querySelectorAll<HTMLElement>(":scope > li")].map(
      (item) => ({
        item,
        name: plain(item.querySelector(".ex > span")?.textContent ?? ""),
      }),
    );
    input.addEventListener("input", () => {
      this.filter();
    });
    clear.addEventListener("click", () => {
      input.value = "";
      this.filter();
      input.focus();
    });
    root.hidden = false;
    // Back to this page keeps what was typed: show its results again.
    this.filter();
  }

  private filter() {
    this.clear.hidden = this.input.value === "";
    const words = plain(this.input.value).split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      this.list.hidden = true;
      this.status.textContent = "";
      return;
    }
    let shown = 0;
    for (const { item, name } of this.lines) {
      const match = words.every((word) => name.includes(word));
      item.hidden = !match;
      if (match) shown += 1;
    }
    this.list.hidden = shown === 0;
    const { one = "", many = "", none = "" } = this.root.dataset;
    this.status.textContent =
      shown === 0
        ? none
        : shown === 1
          ? one
          : many.replace("{n}", String(shown));
  }
}

const root = document.querySelector<HTMLElement>("[data-search]");
const input = root?.querySelector("input");
const status = root?.querySelector<HTMLElement>("[role=status]");
const list = root?.querySelector<HTMLElement>("ul");
const clear = root?.querySelector<HTMLButtonElement>(".ex-search-clear");
if (root && input && status && list && clear) {
  new ExerciseSearch(root, input, status, list, clear);
}
