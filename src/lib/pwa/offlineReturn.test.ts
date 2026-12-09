import { describe, expect, it } from "vitest";
import {
  resolveOfflineRecoveryPath,
  sanitizeOfflineReturnPath,
} from "./offlineReturn";

describe("sanitizeOfflineReturnPath", () => {
  it("keeps same-origin app paths", () => {
    expect(sanitizeOfflineReturnPath("/planner?year=2026-2027")).toBe(
      "/planner?year=2026-2027",
    );
    expect(sanitizeOfflineReturnPath("/ask#chat")).toBe("/ask#chat");
  });

  it("rejects open redirects and the offline document", () => {
    expect(sanitizeOfflineReturnPath("//evil.com")).toBe("/");
    expect(sanitizeOfflineReturnPath("https://evil.com")).toBe("/");
    expect(sanitizeOfflineReturnPath("/~offline")).toBe("/");
    expect(sanitizeOfflineReturnPath("/~offline?x=1")).toBe("/");
  });
});

describe("resolveOfflineRecoveryPath", () => {
  it("prefers the stored return path over /~offline", () => {
    expect(
      resolveOfflineRecoveryPath({
        stored: "/planner?semester=5",
        currentPath: "/~offline",
      }),
    ).toBe("/planner?semester=5");
  });

  it("falls back to the current non-offline URL", () => {
    expect(
      resolveOfflineRecoveryPath({
        stored: null,
        currentPath: "/videos",
        currentSearch: "?year=2026-2027",
      }),
    ).toBe("/videos?year=2026-2027");
  });

  it("uses home only when nothing else is recoverable", () => {
    expect(
      resolveOfflineRecoveryPath({
        stored: null,
        currentPath: "/~offline",
      }),
    ).toBe("/");
  });
});
