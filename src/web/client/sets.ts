// Sets marked `data-set-box` hold what they are worth alone (their rank and estimated
// maximum) in a hidden `.set-box`. This script shows it in a box over the set: on mouse
// hover, on a finger's tap, or when the keyboard reaches the set. A set that links to the
// calculator opens it on a click, on Enter, or on a finger's second tap on the same set.

const SET = "[data-set-box]";
/** Room kept between the box, the set and the screen edges, in pixels. */
const GAP = 8;

/** How the box was last asked for. */
type Input = "mouse" | "touch" | "key";

class SetBox {
  private readonly box = document.createElement("div");
  private shown: HTMLElement | undefined;
  private input: Input = "mouse";

  constructor() {
    this.box.className = "tip set-tip";
    this.box.hidden = true;
    // Screen readers already read the same text inside the set.
    this.box.setAttribute("aria-hidden", "true");
    document.body.append(this.box);

    document.addEventListener("pointerover", (event) => {
      if (event.pointerType !== "mouse") return;
      const set = setOf(event.target);
      if (set !== undefined && set !== this.shown) this.show(set, "mouse");
    });
    document.addEventListener("pointerout", (event) => {
      if (event.pointerType !== "mouse" || this.input !== "mouse") return;
      const set = setOf(event.target);
      const to = setOf(event.relatedTarget);
      if (set !== undefined && set === this.shown && to !== set) this.hide();
    });
    document.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "touch") this.input = "touch";
      else if (event.pointerType === "mouse") this.input = "mouse";
    });
    // A browser sends a click for a tap but not for a finger that scrolls the page.
    document.addEventListener("click", (event) => {
      const set = setOf(event.target);
      if (set === undefined) {
        this.hide();
        return;
      }
      // A finger's first tap shows the box; the second, on the same set, follows the link.
      if (this.input === "touch" && set !== this.shown) {
        event.preventDefault();
        this.show(set, "touch");
      }
    });
    document.addEventListener("focusin", (event) => {
      const set = setOf(event.target);
      // A tap or a click focuses the set too: only the keyboard shows the box here.
      if (set !== undefined && this.input === "key") this.show(set, "key");
    });
    document.addEventListener("focusout", (event) => {
      if (setOf(event.target) === this.shown && this.input === "key") {
        this.hide();
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.hide();
      else if (event.key === "Tab") this.input = "key";
    });
    // The box sits on the screen, not in the page: it follows its set when the page moves.
    window.addEventListener(
      "scroll",
      () => {
        if (this.shown !== undefined) this.place(this.shown);
      },
      { passive: true },
    );
  }

  private show(set: HTMLElement, input: Input) {
    const content = set.querySelector(".set-box");
    if (content === null) return;
    this.input = input;
    this.shown = set;
    this.box.replaceChildren(
      ...[...content.children].map((child) => child.cloneNode(true)),
    );
    // The last line says how to open the calculator with the input in use.
    const hint = this.box.querySelector<HTMLElement>(".tip-hint");
    if (hint !== null && input !== "mouse") {
      hint.textContent = hint.dataset[input] ?? hint.textContent;
    }
    this.box.hidden = false;
    this.place(set);
  }

  /** Above the set when there is room, else below, and never past the screen sides. */
  private place(set: HTMLElement) {
    const at = set.getBoundingClientRect();
    // Measured from the corner, so the old position cannot squeeze its width.
    this.box.style.left = "0";
    this.box.style.top = "0";
    const width = this.box.offsetWidth;
    const height = this.box.offsetHeight;
    const right = document.documentElement.clientWidth - width - GAP;
    const left = Math.max(
      GAP,
      Math.min(at.left + at.width / 2 - width / 2, right),
    );
    const above = at.top - height - GAP;
    this.box.style.left = `${String(left)}px`;
    this.box.style.top = `${String(above >= GAP ? above : at.bottom + GAP)}px`;
  }

  private hide() {
    this.shown = undefined;
    this.box.hidden = true;
  }
}

function setOf(target: EventTarget | null): HTMLElement | undefined {
  if (!(target instanceof Element)) return undefined;
  return target.closest<HTMLElement>(SET) ?? undefined;
}

new SetBox();
