import { describe, expect, it } from "vitest";
import { driveIdFromDownloadUrl, getDirectDownloadUrl } from "@/lib/driveFileCache";

describe("getDirectDownloadUrl", () => {
  it("encodes drive id with special characters", () => {
    const id = "abc/def+ghi=";
    const url = getDirectDownloadUrl(id);
    expect(url).toBe(
      `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`,
    );
    expect(url).toContain(encodeURIComponent(id));
    expect(url).not.toContain("abc/def");
  });

  it("reads the id back out of the download url", () => {
    const id = "1kj0zPw7zvfw-Is_Z6iVef6Vfl45izYGY";
    expect(driveIdFromDownloadUrl(getDirectDownloadUrl(id))).toBe(id);
    expect(driveIdFromDownloadUrl("not a url")).toBeNull();
  });
});
