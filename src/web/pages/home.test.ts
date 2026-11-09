import { describe, expect, it } from "vitest";
import type { RankingRow } from "../../ranking/index.ts";
import { strongestAndWeakest } from "./home.tsx";

type MuscleRow = Extract<RankingRow, { kind: "muscle" }>;

const ladder = ["Iron 1", "Iron 2", "Bronze 1"];
const muscle = (name: string, rank: string, points: number) =>
  ({ kind: "muscle", muscle: name, rank, points }) as MuscleRow;

describe("strongestAndWeakest", () => {
  it("ranks muscles by rank first, then by points", () => {
    const result = strongestAndWeakest(
      [
        muscle("Abs", "Iron 2", 10),
        muscle("Back", "Bronze 1", 5),
        muscle("Chest", "Iron 2", 90),
        muscle("Legs", "Iron 1", 99),
      ],
      ladder,
    );
    expect(result?.strongest.muscle).toBe("Back");
    expect(result?.weakest.muscle).toBe("Legs");
  });

  it("keeps the first muscle in card order on a tie", () => {
    const result = strongestAndWeakest(
      [
        muscle("Abs", "Iron 2", 40),
        muscle("Back", "Iron 2", 40),
        muscle("Chest", "Iron 1", 3),
        muscle("Legs", "Iron 1", 3),
      ],
      ladder,
    );
    expect(result?.strongest.muscle).toBe("Abs");
    expect(result?.weakest.muscle).toBe("Chest");
  });

  it("names nothing with fewer than two muscles", () => {
    expect(strongestAndWeakest([], ladder)).toBeUndefined();
    expect(
      strongestAndWeakest([muscle("Abs", "Iron 1", 1)], ladder),
    ).toBeUndefined();
  });
});
