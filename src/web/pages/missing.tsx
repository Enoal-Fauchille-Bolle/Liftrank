import { strings } from "../strings.ts";

/** Why a page has nothing to show, with a button to the page that fixes it. */
export function MissingData({ state }: { state: "no-reference" | "no-sets" }) {
  const { text, action } =
    state === "no-reference" ? strings.home.noReference : strings.home.noSets;
  return (
    <div class="missing">
      <p class="muted">{text}</p>
      <a class="button" href="/import">
        {action}
      </a>
    </div>
  );
}
