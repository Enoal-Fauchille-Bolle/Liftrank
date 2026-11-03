import { ImportError } from "../import/types.ts";
import { ReferenceDataError } from "../reference/types.ts";
import { runCli, USAGE, UsageError } from "./run.ts";

try {
  runCli(process.argv.slice(2), (line) => {
    console.log(line);
  });
} catch (error) {
  if (error instanceof UsageError) {
    console.error(`${error.message}\n\n${USAGE}`);
    process.exitCode = 2;
  } else if (
    error instanceof ReferenceDataError ||
    error instanceof ImportError
  ) {
    console.error(error.message);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
