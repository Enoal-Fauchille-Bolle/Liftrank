import { parse } from "csv-parse/sync";
import type { z } from "zod";

export interface CsvTable {
  readonly header: readonly string[];
  readonly rows: readonly {
    readonly line: number;
    readonly cells: Record<string, string>;
  }[];
}

/** Path of a Zod issue as a prefix such as `from: `, or nothing at the top level. */
export const where = (issue: z.core.$ZodIssue) =>
  issue.path.length > 0 ? `${issue.path.map(String).join(".")}: ` : "";

/** Parses CSV text into trimmed cells keyed by header; `file` only labels problems. */
export function readCsv(file: string, text: string, problems: string[]) {
  let header: string[] = [];
  try {
    const parsed = parse<Record<string, string>>(text, {
      columns: (first: string[]) => {
        header = first;
        return first;
      },
      bom: true,
      // Without this, the first line ending found applies to the whole file.
      record_delimiter: ["\r\n", "\n"],
      trim: true,
      skip_empty_lines: true,
      info: true,
    }) as unknown as {
      info: { lines: number };
      record: Record<string, string>;
    }[];
    return {
      header,
      rows: parsed.map(({ info, record }) => ({
        line: info.lines,
        cells: record,
      })),
    } satisfies CsvTable;
  } catch (error) {
    problems.push(
      `${file}: ${error instanceof Error ? error.message : "cannot be parsed"}`,
    );
    return undefined;
  }
}
