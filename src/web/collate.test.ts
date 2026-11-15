import { describe, expect, it } from "vitest";
import { compareFrench } from "./collate.ts";

describe("compareFrench", () => {
  it("sorts accented and lowercase names with their base letter", () => {
    expect(
      ["Triceps", "Épaules", "Dos", "écartés haltères", "Oiseau"].sort(
        compareFrench,
      ),
    ).toEqual(["Dos", "écartés haltères", "Épaules", "Oiseau", "Triceps"]);
  });

  it("keeps names that differ only by an accent apart", () => {
    expect(compareFrench("Elevation", "Élévation")).not.toBe(0);
  });
});
