import { describe, expect, it } from "vitest";
import { groupVideosByUnit } from "./videoGroups";

describe("groupVideosByUnit", () => {
  it("keeps videos with no unit in a separate section", () => {
    const grouped = groupVideosByUnit([
      { id: "a", unit: "Unit 2" },
      { id: "b", unit: null },
      { id: "c", unit: "  " },
      { id: "d", unit: "Unit 1" },
      { id: "e", unit: "Unit 2" },
    ]);
    expect(grouped.ungrouped.map((row) => row.id)).toEqual(["b", "c"]);
    expect(grouped.groups.map((group) => group.unit)).toEqual(["Unit 1", "Unit 2"]);
    expect(grouped.groups[1]?.videos.map((row) => row.id)).toEqual(["a", "e"]);
  });
});
