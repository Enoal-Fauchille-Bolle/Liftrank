// What the AI writes, turned into HTML. It knows the part of Markdown the AI is asked to
// use, and everything else stays text: no HTML, no image and no link, since one could
// carry the user's data to another site.
import type { Child } from "hono/jsx";

type Align = "left" | "center" | "right";

type Block =
  | { readonly type: "paragraph"; readonly text: string }
  | {
      readonly type: "heading";
      readonly level: number;
      readonly text: string;
    }
  | { readonly type: "code"; readonly text: string }
  | { readonly type: "quote"; readonly blocks: readonly Block[] }
  | { readonly type: "rule" }
  | {
      readonly type: "list";
      /** The number of the first item; undefined for bullets. */
      readonly start: number | undefined;
      readonly items: readonly (readonly Block[])[];
    }
  | {
      readonly type: "table";
      readonly align: readonly (Align | undefined)[];
      readonly head: readonly string[];
      readonly rows: readonly (readonly string[])[];
    };

/** Deeper lists, quotes or marks stay text, so a strange answer cannot exhaust the stack. */
const MAX_DEPTH = 6;

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^ {0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/;
const QUOTE = /^ {0,3}>\s?/;
const ITEM = /^(\s*)([-*+•]|(\d{1,9})[.)])\s+(?=\S)/;
const DIVIDER_CELL = /^:?-+:?$/;

const indentOf = (line: string) => line.length - line.trimStart().length;

/** The cells of a table row; `\|` is a bar inside a cell. */
function cells(line: string): string[] {
  const row = line
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "");
  return row
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll("\\|", "|"));
}

/** The alignments of the line under a table's head, or undefined for any other line. */
function divider(line: string | undefined): (Align | undefined)[] | undefined {
  if (line?.includes("|") !== true) return undefined;
  const parts = cells(line);
  if (!parts.every((part) => DIVIDER_CELL.test(part))) return undefined;
  return parts.map((part) =>
    part.endsWith(":")
      ? part.startsWith(":")
        ? "center"
        : "right"
      : part.startsWith(":")
        ? "left"
        : undefined,
  );
}

class Lines {
  #at = 0;
  readonly #lines: readonly string[];

  constructor(lines: readonly string[]) {
    this.#lines = lines;
  }

  peek(ahead = 0): string | undefined {
    return this.#lines[this.#at + ahead];
  }

  next(): string {
    return this.#lines[this.#at++] ?? "";
  }

  /** Takes the lines up to the first one `wanted` refuses. */
  while(wanted: (line: string) => boolean): string[] {
    const taken: string[] = [];
    for (;;) {
      const line = this.peek();
      if (line === undefined || !wanted(line)) return taken;
      taken.push(this.next());
    }
  }
}

const startsTable = (lines: Lines) =>
  lines.peek()?.includes("|") === true && divider(lines.peek(1)) !== undefined;

const startsBlock = (line: string) =>
  FENCE.test(line) ||
  HEADING.test(line) ||
  RULE.test(line) ||
  QUOTE.test(line) ||
  ITEM.test(line);

function parseBlocks(source: readonly string[], depth = 0): Block[] {
  const lines = new Lines(source);
  const blocks: Block[] = [];
  for (let line = lines.peek(); line !== undefined; line = lines.peek()) {
    const fence = FENCE.exec(line)?.[1];
    const heading = HEADING.exec(line);
    if (line.trim() === "") {
      lines.next();
    } else if (fence !== undefined) {
      blocks.push(readCode(lines, fence));
    } else if (heading !== null) {
      lines.next();
      const [, marks = "", text = ""] = heading;
      blocks.push({ type: "heading", level: marks.length, text });
    } else if (RULE.test(line)) {
      lines.next();
      blocks.push({ type: "rule" });
    } else if (QUOTE.test(line) && depth < MAX_DEPTH) {
      const inside = lines
        .while((l) => QUOTE.test(l))
        .map((l) => l.replace(QUOTE, ""));
      blocks.push({ type: "quote", blocks: parseBlocks(inside, depth + 1) });
    } else if (ITEM.test(line) && depth < MAX_DEPTH) {
      blocks.push(readList(lines, depth));
    } else if (startsTable(lines)) {
      blocks.push(readTable(lines));
    } else {
      const text = [lines.next()];
      while (!startsTable(lines)) {
        const more = lines.peek();
        if (more === undefined || more.trim() === "" || startsBlock(more))
          break;
        text.push(lines.next());
      }
      blocks.push({
        type: "paragraph",
        text: text.map((l) => l.trim()).join("\n"),
      });
    }
  }
  return blocks;
}

/** A block left open, as while the AI writes it, goes on to the end. */
function readCode(lines: Lines, fence: string): Block {
  const indent = indentOf(lines.next());
  const closes = (line: string) => {
    const text = line.trim();
    return (
      text.length >= fence.length &&
      text === (fence[0] ?? "").repeat(text.length)
    );
  };
  const inside = lines.while((line) => !closes(line));
  lines.next();
  return {
    type: "code",
    text: inside
      .map((line) => line.slice(Math.min(indent, indentOf(line))))
      .join("\n"),
  };
}

function readList(lines: Lines, depth: number): Block {
  const first = ITEM.exec(lines.peek() ?? "");
  const base = first?.[1]?.length ?? 0;
  const start = first?.[3] === undefined ? undefined : Number(first[3]);
  const items: (readonly Block[])[] = [];
  /** The mark of this list's next item, when the line at `ahead` is one. */
  const itemAt = (ahead = 0) => {
    const found = ITEM.exec(lines.peek(ahead) ?? "");
    return found !== null &&
      (found[1]?.length ?? 0) <= base + 1 &&
      (found[3] === undefined) === (start === undefined)
      ? found
      : undefined;
  };
  for (let item = itemAt(); item !== undefined; item = itemAt()) {
    const content = [lines.next().slice(item[0].length)];
    for (;;) {
      const line = lines.peek();
      if (line === undefined) break;
      if (line.trim() === "") {
        // A blank line stays in the item only when what follows is indented under it.
        const after = lines.peek(1);
        if (after === undefined || after.trim() === "") break;
        if (indentOf(after) <= base + 1) break;
      } else if (indentOf(line) <= base + 1 && startsBlock(line)) {
        break;
      }
      content.push(lines.next());
    }
    const [head = "", ...rest] = content;
    const indent = Math.min(
      ...rest.filter((l) => l.trim() !== "").map(indentOf),
      item[0].length,
    );
    items.push(
      parseBlocks([head, ...rest.map((l) => l.slice(indent))], depth + 1),
    );
    // Blank lines between two items of the same list.
    let blank = 0;
    while (lines.peek(blank)?.trim() === "") blank++;
    if (blank > 0 && itemAt(blank) !== undefined) {
      for (let n = 0; n < blank; n++) lines.next();
    }
  }
  return { type: "list", start, items };
}

function readTable(lines: Lines): Block {
  const head = cells(lines.next());
  const align = divider(lines.next()) ?? [];
  const rows = lines
    .while((line) => line.includes("|"))
    .map((line) => {
      const row = cells(line);
      return head.map((_, n) => row[n] ?? "");
    });
  return { type: "table", align, head, rows };
}

const ESCAPABLE = /[!-/:-@[-`{-~]/;
const WORD = /[\p{L}\p{N}]/u;
const LINE_BREAK = /^<br\s*\/?>/i;

/** Where a mark such as `**` closes, or -1. */
function closing(text: string, mark: string, from: number): number {
  const char = mark[0] ?? "";
  for (
    let at = text.indexOf(mark, from);
    at !== -1;
    at = text.indexOf(mark, at + 1)
  ) {
    if (text[at - 1] === "\\" || /\s/.test(text[at - 1] ?? " ")) continue;
    if (mark.length === 1) {
      // Part of a double mark, or inside a word.
      if (text[at + 1] === char || text[at - 1] === char) continue;
      if (WORD.test(text[at + 1] ?? "")) continue;
    }
    // "***" closes an inner mark first.
    let end = at;
    while (text[end + mark.length] === char) end++;
    if (end > from) return end;
  }
  return -1;
}

/** Bold, italics, struck text and code; the text of a link, followed by its address. */
function inline(text: string, depth = 0): Child[] {
  const out: Child[] = [];
  let plain = "";
  /** Marks found without an end: looking again would only cost time. */
  const unclosed = new Set<string>();
  const add = (node: Child) => {
    if (plain !== "") out.push(plain);
    plain = "";
    out.push(node);
  };
  let at = 0;
  while (at < text.length) {
    const char = text[at] ?? "";
    const next = text[at + 1] ?? "";
    if (char === "\\" && ESCAPABLE.test(next)) {
      plain += next;
      at += 2;
      continue;
    }
    if (char === "\n") {
      add(<br />);
      at++;
      continue;
    }
    if (char === "<") {
      const found = LINE_BREAK.exec(text.slice(at, at + 8));
      if (found !== null) {
        add(<br />);
        at += found[0].length;
        continue;
      }
    }
    if (char === "`") {
      const mark = /^`+/.exec(text.slice(at))?.[0] ?? char;
      const end = unclosed.has(mark)
        ? -1
        : text.indexOf(mark, at + mark.length);
      if (end === -1) {
        unclosed.add(mark);
        plain += mark;
      } else {
        add(<code>{text.slice(at + mark.length, end).trim()}</code>);
      }
      at = end === -1 ? at + mark.length : end + mark.length;
      continue;
    }
    if (char === "[" || (char === "!" && next === "[")) {
      const found =
        /^!?\[([^[\]\n]{0,500})\]\(([^()\s]{0,2000})[^()\n]{0,200}\)/.exec(
          text.slice(at, at + 2800),
        );
      if (found !== null) {
        const [whole, label = "", address = ""] = found;
        plain +=
          char === "!" || label === address || address === ""
            ? label
            : `${label} (${address})`;
        at += whole.length;
        continue;
      }
    }
    if (char === "*" || char === "_" || char === "~") {
      const mark = next === char ? char + char : char;
      const before = text[at - 1] ?? "";
      const opens =
        depth < MAX_DEPTH &&
        !unclosed.has(mark) &&
        mark !== "~" &&
        !/\s/.test(text[at + mark.length] ?? " ") &&
        !((mark.length === 1 || char === "_") && WORD.test(before));
      const end = opens ? closing(text, mark, at + mark.length) : -1;
      if (opens && end === -1) unclosed.add(mark);
      if (end === -1) {
        plain += mark;
        at += mark.length;
        continue;
      }
      const inside = inline(text.slice(at + mark.length, end), depth + 1);
      add(
        char === "~" ? (
          <s>{inside}</s>
        ) : mark.length === 2 ? (
          <strong>{inside}</strong>
        ) : (
          <em>{inside}</em>
        ),
      );
      at = end + mark.length;
      continue;
    }
    plain += char;
    at++;
  }
  if (plain !== "") out.push(plain);
  return out;
}

function Blocks({ blocks }: { blocks: readonly Block[] }) {
  return (
    <>
      {blocks.map((block) => (
        <BlockView block={block} />
      ))}
    </>
  );
}

/** An item that holds one paragraph shows it without the margins of one. */
function Item({ blocks }: { blocks: readonly Block[] }) {
  const [first, ...rest] = blocks;
  if (first?.type !== "paragraph") {
    return (
      <li>
        <Blocks blocks={blocks} />
      </li>
    );
  }
  return (
    <li>
      {inline(first.text)}
      <Blocks blocks={rest} />
    </li>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "paragraph":
      return <p>{inline(block.text)}</p>;
    case "heading": {
      // The page's own title is its only `h1`.
      const Title = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
      return <Title>{inline(block.text)}</Title>;
    }
    case "code":
      return (
        <pre tabindex={0}>
          <code>{block.text}</code>
        </pre>
      );
    case "quote":
      return (
        <blockquote>
          <Blocks blocks={block.blocks} />
        </blockquote>
      );
    case "rule":
      return <hr />;
    case "list": {
      const items = block.items.map((blocks) => <Item blocks={blocks} />);
      return block.start === undefined ? (
        <ul>{items}</ul>
      ) : (
        <ol start={block.start === 1 ? undefined : block.start}>{items}</ol>
      );
    }
    case "table": {
      const align = (n: number) => {
        const side = block.align[n];
        return side === undefined ? undefined : `text-align: ${side}`;
      };
      return (
        <div class="chat-table" tabindex={0}>
          <table>
            <thead>
              <tr>
                {block.head.map((cell, n) => (
                  <th scope="col" style={align(n)}>
                    {inline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr>
                  {row.map((cell, n) => (
                    <td style={align(n)}>{inline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
  }
}

/** Closes a bold text still being written, whose two stars would show until its end. */
function closeBold(text: string): string {
  const last = text.slice(text.lastIndexOf("\n") + 1);
  if (last.split("**").length % 2 === 1) return text;
  const trimmed = text.trimEnd();
  return trimmed.endsWith("**") ? trimmed.slice(0, -2) : `${trimmed}**`;
}

/** `writing`: the end of the text is still to come. */
export function Markdown({
  text,
  writing = false,
}: {
  text: string;
  writing?: boolean;
}) {
  const source = writing ? closeBold(text) : text;
  return (
    <Blocks
      blocks={parseBlocks(
        source.replaceAll("\r\n", "\n").replaceAll("\t", "    ").split("\n"),
      )}
    />
  );
}
