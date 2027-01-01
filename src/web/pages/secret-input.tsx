import { text } from "../language.ts";

/**
 * A field for a password or a key, hidden as it is typed. Its eye shows what is in it: the
 * page keeps the button out of sight until the reveal script can answer it.
 */
export function SecretInput(props: {
  id: string;
  name: string;
  autocomplete: "current-password" | "new-password" | "off";
  minlength?: number;
  required?: boolean;
  "aria-invalid"?: string | undefined;
  "aria-describedby"?: string | undefined;
}) {
  const label = text().showTyped;
  return (
    <span class="secret">
      {/* Once shown it is plain text, which some browsers send away to check its spelling. */}
      <input
        type="password"
        autocapitalize="none"
        spellcheck={false}
        {...props}
      />
      <button
        type="button"
        class="reveal"
        title={label}
        aria-label={label}
        aria-pressed="false"
        aria-controls={props.id}
      >
        {/* An eye, crossed out while the text is shown. */}
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M2.5 12C5 7.5 8.3 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-5.8 6.5-9.5 6.5S5 16.5 2.5 12zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6" />
          <path class="slash" d="M4 20L20 4" />
        </svg>
      </button>
    </span>
  );
}
