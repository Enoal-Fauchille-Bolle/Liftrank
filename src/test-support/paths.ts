import { fileURLToPath } from "node:url";

/**
 * Small invented reference files and workouts, the base of the tests. Kept apart
 * from `examples/`, whose richer set serves the try-out and the screenshots, so
 * that set can change without moving the values the tests expect.
 */
export const EXAMPLES_DIR = fileURLToPath(
  new URL("./examples", import.meta.url),
);
