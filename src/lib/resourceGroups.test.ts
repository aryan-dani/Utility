import { describe, expect, it } from "vitest";
import {
  assignmentFolderId,
  folderIdForResource,
  groupByYear,
  parseYearKey,
  yearFolderId,
} from "@/lib/resourceGroups";
import type { ResourceItem } from "@/lib/dataFetcher";

function makeItem(title: string, category: string, id = "1"): ResourceItem {
  return {
    id,
    title,
    category,
    subject_name: "ML",
    file_url: "",
    subject_id: "ml",
    created_at: "2026-01-01T00:00:00.000Z",
  } as ResourceItem;
}

describe("folderIdForResource", () => {
  it("deep-links letter-variant assignments to the child folder", () => {
    const id = folderIdForResource(
      makeItem("Sem_5_MLL_Assignment_2A_Notebook.ipynb", "codes"),
    );
    expect(id).toContain("assignment-2a");
  });

  it("uses base assignment folder for plain numbers", () => {
    const id = folderIdForResource(
      makeItem("Sem_5_MLL_Assignment_3_FCFS.c", "codes"),
    );
    expect(id).toBe(assignmentFolderId("3", "ML"));
  });
});

describe("parseYearKey", () => {
  it("reads years from underscore PYQ titles", () => {
    expect(parseYearKey("GML_PYQ_2024_End.pdf")).toBe(2024);
    expect(parseYearKey("OS_PYQ_2023_Mid.pdf")).toBe(2023);
  });

  it("still reads spaced titles", () => {
    expect(parseYearKey("GML PYQ 2022 End")).toBe(2022);
  });
});

describe("groupByYear", () => {
  it("groups underscore PYQ titles by year instead of Other files", () => {
    const { folders, loose } = groupByYear(
      [
        makeItem("GML_PYQ_2024_End.pdf", "pyq", "a"),
        makeItem("GML_PYQ_2023_Mid.pdf", "pyq", "b"),
        makeItem("GML_PYQ_2024_Mid.pdf", "pyq", "c"),
      ],
      "GML",
    );
    expect(folders.map((f) => f.label)).toEqual(["2024", "2023"]);
    expect(folders[0].id).toBe(yearFolderId(2024, "GML"));
    expect(folders[0].files).toHaveLength(2);
    expect(loose).toEqual([]);
    expect(folders.some((f) => /other/i.test(f.label))).toBe(false);
  });

  it("returns yearless PYQs as loose items, not folders", () => {
    const { folders, loose } = groupByYear(
      [makeItem("GML_Previous_Paper.pdf", "pyq", "x")],
      "GML",
    );
    expect(folders).toEqual([]);
    expect(loose).toHaveLength(1);
    expect(loose[0].title).toBe("GML_Previous_Paper.pdf");
  });
});
