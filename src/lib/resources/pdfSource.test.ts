import { describe, expect, it } from "vitest";
import {
  candidateFileUrls,
  preferredPdfRangeUrls,
  stripPdfUrlHash,
} from "./pdfSource";

const ORIGINS = [
  "https://files.utilityos.tech",
  "https://utility-files.aryandani.com",
];

describe("stripPdfUrlHash", () => {
  it("removes a page fragment", () => {
    expect(
      stripPdfUrlHash("https://files.utilityos.tech/r/id/hash.pdf#page=3"),
    ).toBe("https://files.utilityos.tech/r/id/hash.pdf");
  });
});

describe("candidateFileUrls", () => {
  it("lists every files host for the same mirror path", () => {
    expect(
      candidateFileUrls(
        "https://files.utilityos.tech/r/abc/deadbeef.pdf#page=2",
        ORIGINS,
      ),
    ).toEqual([
      "https://files.utilityos.tech/r/abc/deadbeef.pdf",
      "https://utility-files.aryandani.com/r/abc/deadbeef.pdf",
    ]);
  });

  it("leaves a non-files URL alone", () => {
    expect(
      candidateFileUrls("https://drive.google.com/file/d/abc/preview", ORIGINS),
    ).toEqual(["https://drive.google.com/file/d/abc/preview"]);
  });
});

describe("preferredPdfRangeUrls", () => {
  it("uses the files hosts and skips Drive when the browser cannot read it", () => {
    expect(
      preferredPdfRangeUrls({
        driveUrl:
          "https://drive.usercontent.google.com/download?id=abc&export=download&confirm=t",
        filesUrl: "https://files.utilityos.tech/r/abc/deadbeef.pdf#page=4",
        origins: ORIGINS,
      }),
    ).toEqual([
      "https://files.utilityos.tech/r/abc/deadbeef.pdf",
      "https://utility-files.aryandani.com/r/abc/deadbeef.pdf",
    ]);
  });

  it("appends Drive only after it has been confirmed readable", () => {
    expect(
      preferredPdfRangeUrls({
        includeDrive: true,
        driveUrl:
          "https://drive.usercontent.google.com/download?id=abc&export=download&confirm=t",
        filesUrl: "https://files.utilityos.tech/r/abc/deadbeef.pdf",
        origins: ORIGINS,
      })[2],
    ).toBe(
      "https://drive.usercontent.google.com/download?id=abc&export=download&confirm=t",
    );
  });
});
