import { readFileSync } from "node:fs";
import {
  checkReferenceUpdate,
  FILES,
  memorySource,
} from "../reference/files.ts";
import type { ScalePart } from "./scale-form.ts";

/**
 * The ladder of `examples/scale.json`, 25 ranks by percentile from Iron 1 to Titan,
 * which "Start from the example" copies. The image ships that file beside `dist`.
 */
export function exampleScale(): ScalePart {
  const file = readFileSync(
    new URL("../../examples/scale.json", import.meta.url),
    "utf8",
  );
  const { accepted, refused } = checkReferenceUpdate(
    memorySource(new Map([[FILES.scale, file]])),
    {},
  );
  if (accepted.scale === undefined) {
    throw new Error(
      `Invalid example scale: ${[...refused.values()].join("; ")}`,
    );
  }
  return accepted.scale;
}
