import { describe, expect, it } from "vitest";
import { getResourceCategory } from "@/lib/dataFetcher";

describe("getResourceCategory", () => {
  it("detects PYQ from Sem_N_PYQ path segments", () => {
    expect(
      getResourceCategory(
        "GML_End.pdf",
        "https://example.com/2026-2027/AIDS/Sem_5_AIDS/Sem_5_PYQ/GML/GML_End.pdf",
      ),
    ).toBe("pyq");
  });

  it("detects PYQ from underscore titles", () => {
    expect(getResourceCategory("GML_PYQ_2024_End.pdf", "")).toBe("pyq");
  });
});
