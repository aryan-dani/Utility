import { describe, expect, it } from "vitest";
import { collectPdfPageText, type PdfTextPage } from "./pdfIndex";

function page(text: string): PdfTextPage {
  return {
    async getTextContent() {
      return { items: [{ str: text }] };
    },
  };
}

describe("collectPdfPageText", () => {
  it("collects every page and marks the index complete", async () => {
    const result = await collectPdfPageText({
      numPages: 2,
      async getPage(n) {
        return page(n === 1 ? "Software Design" : "Syllabus");
      },
    });
    expect(result.complete).toBe(true);
    expect(result.texts[1]).toBe("Software Design");
    expect(result.texts[2]).toBe("Syllabus");
  });

  it("stops when a page never returns", async () => {
    const result = await collectPdfPageText(
      {
        numPages: 2,
        async getPage(n) {
          if (n === 2) return new Promise<PdfTextPage>(() => {});
          return page("Unit II");
        },
      },
      { pageTimeoutMs: 20 },
    );
    expect(result.complete).toBe(false);
    expect(result.texts[1]).toBe("Unit II");
  });
});
