import { strings } from "../strings.ts";

/** Why a page has nothing to show, with the server command that fixes it. */
export function MissingData({ state }: { state: "no-reference" | "no-sets" }) {
  const { text, command } =
    state === "no-reference" ? strings.home.noReference : strings.home.noSets;
  return (
    <>
      <p class="muted">{text}</p>
      <p>
        <code class="command">{command}</code>
      </p>
    </>
  );
}
