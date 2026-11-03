import { fileURLToPath } from "node:url";

/** Invented reference files: the model for new instances and the base of the tests. */
export const EXAMPLES_DIR = fileURLToPath(
  new URL("../../examples", import.meta.url),
);
