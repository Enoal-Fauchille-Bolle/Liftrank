import { text } from "../language.ts";

/** Why a page has nothing to show, with a button to the page that fixes it. */
export function MissingData({ state }: { state: "no-reference" | "no-sets" }) {
  const { text: message, action } =
    state === "no-reference" ? text().home.noReference : text().home.noSets;
  return (
    <div class="missing">
      <p class="muted">{message}</p>
      <a class="button" href="/import">
        {action}
      </a>
    </div>
  );
}
