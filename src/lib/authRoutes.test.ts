import { describe, expect, it } from "vitest";
import {
  isAuthPage,
  isPublicPath,
  navigationPathname,
  normalizePathname,
} from "./authRoutes";

describe("authRoutes", () => {
  it("normalizes empty and prerender /index to /", () => {
    expect(normalizePathname(null)).toBe("/");
    expect(normalizePathname(undefined)).toBe("/");
    expect(normalizePathname("")).toBe("/");
    expect(normalizePathname("/index")).toBe("/");
    expect(normalizePathname("/")).toBe("/");
    expect(normalizePathname("/resources")).toBe("/resources");
  });

  it("refuses to invent / for router navigation when pathname is missing", () => {
    expect(navigationPathname(null)).toBeNull();
    expect(navigationPathname(undefined)).toBeNull();
    expect(navigationPathname("")).toBeNull();
    expect(navigationPathname("/index")).toBe("/");
    expect(navigationPathname("/planner")).toBe("/planner");
  });

  it("keeps marketing, legal, campus, and share links public", () => {
    expect(isPublicPath("/")).toBe(true);
    expect(isPublicPath("/index")).toBe(true);
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/privacy")).toBe(true);
    expect(isPublicPath("/support")).toBe(true);
    expect(isPublicPath("/campus")).toBe(true);
    expect(isPublicPath("/campus/seating")).toBe(true);
    expect(isPublicPath("/clipboard/s/ab3km2")).toBe(true);
    expect(isPublicPath("/c/ab3km2")).toBe(true);
    expect(isPublicPath("/mit-wpu")).toBe(true);
    expect(isPublicPath("/mit-wpu/aids/semester/5")).toBe(true);
    expect(isPublicPath("/gpa")).toBe(true);
    expect(isPublicPath("/visualize")).toBe(true);
    expect(isPublicPath("/visualize/bfs")).toBe(true);
    expect(isPublicPath("/resources")).toBe(true);
    expect(isPublicPath("/resources/AIDS/5")).toBe(true);
    expect(isPublicPath("/syllabus")).toBe(true);
    expect(isPublicPath("/videos")).toBe(true);
    expect(isPublicPath("/videos/watch")).toBe(true);
    expect(isPublicPath("/timer")).toBe(true);
    expect(isPublicPath("/qa")).toBe(false);
    expect(isPublicPath("/community")).toBe(false);
    expect(isPublicPath("/ask")).toBe(false);
    expect(isPublicPath("/clipboard")).toBe(false);
    expect(isPublicPath("/planner")).toBe(false);
    expect(isPublicPath("/notes")).toBe(false);
    expect(isPublicPath("/srs")).toBe(false);
  });

  it("recognizes auth pages", () => {
    expect(isAuthPage("/login")).toBe(true);
    expect(isAuthPage("/signup")).toBe(true);
    expect(isAuthPage("/planner")).toBe(false);
  });
});
