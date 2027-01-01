import type { Child, PropsWithChildren } from "hono/jsx";
import { text } from "../language.ts";

/**
 * One folded line of a settings card, its form under it. It opens on its own when its
 * form was refused, so the error shows; the saved message sits under the line, outside
 * the fold, so it shows with the line folded. The id stays on the line, so the form's
 * answer opens scrolled to it and `swap.js` focuses its message.
 */
export function FoldRow({
  id,
  title,
  value,
  open,
  saved,
  children,
}: PropsWithChildren<{
  id: string;
  title: string;
  value?: string;
  open: boolean;
  saved: Child;
}>) {
  return (
    <div class="account-row" id={id}>
      <details open={open}>
        <summary>
          <span class="account-what">
            <b>{title}</b>
            {value !== undefined && <span>{value}</span>}
          </span>
          <span class="button quiet account-edit">{text().settings.edit}</span>
        </summary>
        {children}
      </details>
      {saved}
    </div>
  );
}

/** "Cancel", hidden until `settings.js` shows it, then the form's own button. */
export function RowActions({ submit }: { submit: string }) {
  return (
    <div class="row-actions">
      <button type="button" class="quiet fold-cancel" data-fold="">
        {text().settings.cancel}
      </button>
      <button type="submit">{submit}</button>
    </div>
  );
}
