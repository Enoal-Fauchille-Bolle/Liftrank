// Links marked `data-swap` stay on the same page: the script loads their address in the
// background and swaps in the `main` of the page the server returns, then changes the
// address. Without it, or when the request fails, the link loads its page as usual.

const LINK = "a[data-swap]";

/** Marks the history entries this script can swap back to. */
interface SwapState {
  readonly swap: true;
}

const isSwapState = (state: unknown): state is SwapState =>
  typeof state === "object" &&
  state !== null &&
  (state as Partial<SwapState>).swap === true;

class PageSwap {
  private request: AbortController | undefined;

  constructor() {
    // The first entry gets the mark too, so Back can swap to it.
    window.history.replaceState({ swap: true }, "", window.location.href);
    document.addEventListener("click", (event) => {
      this.onClick(event);
    });
    window.addEventListener("popstate", (event) => {
      if (isSwapState(event.state)) void this.load(window.location.href, false);
    });
  }

  private onClick(event: MouseEvent) {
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
    const link = event.target.closest<HTMLAnchorElement>(LINK);
    if (link === null || link.origin !== window.location.origin) return;
    event.preventDefault();
    // The current option: nothing to load.
    if (link.href === window.location.href) return;
    void this.load(link.href, true);
  }

  /** `push`: a pressed link adds a history entry; Back and Forward do not. */
  private async load(url: string, push: boolean) {
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    let html: string;
    try {
      const response = await fetch(url, {
        signal: request.signal,
        headers: { Accept: "text/html" },
      });
      // A session that ended sends the login page: go there.
      if (
        response.redirected &&
        new URL(response.url).pathname !== new URL(url).pathname
      ) {
        window.location.assign(response.url);
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
      html = await response.text();
    } catch (error) {
      if (request.signal.aborted) return;
      console.warn("Page swap failed", error);
      window.location.assign(url);
      return;
    }
    if (this.request !== request) return;
    const doc = new DOMParser().parseFromString(html, "text/html");
    const fresh = doc.querySelector("main");
    const main = document.querySelector("main");
    if (fresh === null || main === null) {
      window.location.assign(url);
      return;
    }
    main.replaceWith(document.adoptNode(fresh));
    document.title = doc.title;
    if (push) window.history.pushState({ swap: true }, "", url);
    // The pressed link is gone with the old block: its copy in the new one takes the focus.
    const path = new URL(url).pathname + new URL(url).search;
    for (const link of fresh.querySelectorAll<HTMLAnchorElement>(LINK)) {
      if (link.getAttribute("href") === path) {
        if (push) link.focus({ preventScroll: true });
        break;
      }
    }
  }
}

new PageSwap();
