/** The input of a tool call, undefined when the AI did not write valid JSON. */
export function parseInput(json: string): unknown {
  // Some models send nothing for a tool that takes nothing.
  if (json.trim() === "") return {};
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}
