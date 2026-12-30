import { describe, expect, it, afterEach, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";

const { verifyIdToken } = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  adminAuth: () => ({ verifyIdToken }),
}));

import {
  getAdminEmails,
  getAdminUids,
  isAdminUser,
  isAuthFailure,
  requireUser,
  requireAdmin,
  requireRecentUser,
} from "@/lib/apiAuth";

describe("getAdminEmails", () => {
  const original = process.env.ADMIN_EMAILS;

  afterEach(() => {
    process.env.ADMIN_EMAILS = original;
  });

  it("parses comma-separated emails trimmed and lowercased", () => {
    process.env.ADMIN_EMAILS = " Admin@Example.com ,  ";
    expect(getAdminEmails()).toEqual(["admin@example.com"]);
  });

  it("returns empty array when unset", () => {
    delete process.env.ADMIN_EMAILS;
    expect(getAdminEmails()).toEqual([]);
  });
});

describe("isAuthFailure", () => {
  it("returns true for NextResponse", () => {
    const res = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    expect(isAuthFailure(res)).toBe(true);
  });

  it("returns false for AuthedUser", () => {
    expect(isAuthFailure({ uid: "u1", email: "a@b.com", authTime: 1 })).toBe(
      false,
    );
  });
});

describe("requireUser", () => {
  beforeEach(() => {
    verifyIdToken.mockReset();
  });

  it("returns 401 without bearer token", async () => {
    const res = await requireUser(new Request("http://localhost/api"));
    expect(isAuthFailure(res)).toBe(true);
    if (isAuthFailure(res)) expect(res.status).toBe(401);
  });

  it("returns 401 for invalid token", async () => {
    verifyIdToken.mockRejectedValueOnce(new Error("bad token"));
    const res = await requireUser(
      new Request("http://localhost/api", {
        headers: { Authorization: "Bearer bad" },
      }),
    );
    expect(isAuthFailure(res)).toBe(true);
    if (isAuthFailure(res)) expect(res.status).toBe(401);
  });

  it("returns 503 when the token check times out", async () => {
    vi.useFakeTimers();
    verifyIdToken.mockReturnValueOnce(new Promise(() => {}));
    const pending = requireUser(
      new Request("http://localhost/api", {
        headers: { Authorization: "Bearer slow" },
      }),
    );
    await vi.advanceTimersByTimeAsync(5_000);
    const res = await pending;
    expect(isAuthFailure(res)).toBe(true);
    if (isAuthFailure(res)) {
      expect(res.status).toBe(503);
      await expect(res.json()).resolves.toMatchObject({ retryable: true });
    }
    expect(verifyIdToken).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("returns user on success", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "u1",
      email: "user@example.com",
      email_verified: true,
    });
    const result = await requireUser(
      new Request("http://localhost/api", {
        headers: { Authorization: "Bearer good" },
      }),
    );
    expect(isAuthFailure(result)).toBe(false);
    expect(result).toEqual({
      uid: "u1",
      email: "user@example.com",
      authTime: 0,
      emailVerified: true,
    });
  });
});

describe("requireRecentUser", () => {
  beforeEach(() => {
    verifyIdToken.mockReset();
  });

  it("returns 401 with requires-recent-login when auth_time is stale", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "u1",
      email: "user@example.com",
      auth_time: Math.floor(Date.now() / 1000) - 10 * 60,
    });
    const res = await requireRecentUser(
      new Request("http://localhost/api", {
        headers: { Authorization: "Bearer good" },
      }),
    );
    expect(isAuthFailure(res)).toBe(true);
    if (isAuthFailure(res)) {
      expect(res.status).toBe(401);
      await expect(res.json()).resolves.toMatchObject({
        code: "requires-recent-login",
      });
    }
  });

  it("returns user when auth_time is recent", async () => {
    const authTime = Math.floor(Date.now() / 1000) - 30;
    verifyIdToken.mockResolvedValueOnce({
      uid: "u1",
      email: "user@example.com",
      auth_time: authTime,
    });
    const result = await requireRecentUser(
      new Request("http://localhost/api", {
        headers: { Authorization: "Bearer good" },
      }),
    );
    expect(isAuthFailure(result)).toBe(false);
    expect(result).toEqual({
      uid: "u1",
      email: "user@example.com",
      authTime,
      emailVerified: false,
    });
  });
});

describe("getAdminUids / isAdminUser", () => {
  const originalEmails = process.env.ADMIN_EMAILS;
  const originalUids = process.env.ADMIN_UIDS;

  afterEach(() => {
    process.env.ADMIN_EMAILS = originalEmails;
    process.env.ADMIN_UIDS = originalUids;
  });

  it("parses ADMIN_UIDS", () => {
    process.env.ADMIN_UIDS = " uid-1 , uid-2 ";
    expect(getAdminUids()).toEqual(["uid-1", "uid-2"]);
  });

  it("matches verified email or uid allowlist", () => {
    process.env.ADMIN_EMAILS = "admin@example.com";
    process.env.ADMIN_UIDS = "VzI1v6Epg8hkiomx0CJ0mPl7ijR2";
    expect(
      isAdminUser({ uid: "VzI1v6Epg8hkiomx0CJ0mPl7ijR2", email: null }),
    ).toBe(true);
    expect(
      isAdminUser({
        uid: "other",
        email: "Admin@Example.com",
        emailVerified: true,
      }),
    ).toBe(true);
    expect(
      isAdminUser({
        uid: "other",
        email: "Admin@Example.com",
        emailVerified: false,
      }),
    ).toBe(false);
    expect(isAdminUser({ uid: "other", email: null })).toBe(false);
  });
});

describe("requireAdmin", () => {
  const originalEmails = process.env.ADMIN_EMAILS;
  const originalUids = process.env.ADMIN_UIDS;

  beforeEach(() => {
    verifyIdToken.mockReset();
    process.env.ADMIN_EMAILS = "admin@example.com";
    process.env.ADMIN_UIDS = "VzI1v6Epg8hkiomx0CJ0mPl7ijR2";
  });

  afterEach(() => {
    process.env.ADMIN_EMAILS = originalEmails;
    process.env.ADMIN_UIDS = originalUids;
  });

  it("returns 503 rather than 403 when the token check times out", async () => {
    vi.useFakeTimers();
    verifyIdToken.mockReturnValueOnce(new Promise(() => {}));
    const pending = requireAdmin(
      new Request("http://localhost/api", {
        headers: { Authorization: "Bearer slow" },
      }),
    );
    await vi.advanceTimersByTimeAsync(5_000);
    const res = await pending;
    expect(isAuthFailure(res)).toBe(true);
    if (isAuthFailure(res)) expect(res.status).toBe(503);
    vi.useRealTimers();
  });

  it("returns 403 when email is not in ADMIN_EMAILS and uid is not listed", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "u1",
      email: "user@example.com",
      email_verified: true,
    });
    const res = await requireAdmin(
      new Request("http://localhost/api", {
        headers: { Authorization: "Bearer good" },
      }),
    );
    expect(isAuthFailure(res)).toBe(true);
    if (isAuthFailure(res)) expect(res.status).toBe(403);
  });

  it("returns 403 when admin email is unverified", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "a1",
      email: "Admin@Example.com",
      email_verified: false,
    });
    const res = await requireAdmin(
      new Request("http://localhost/api", {
        headers: { Authorization: "Bearer good" },
      }),
    );
    expect(isAuthFailure(res)).toBe(true);
    if (isAuthFailure(res)) expect(res.status).toBe(403);
  });

  it("returns user when email is verified admin", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "a1",
      email: "Admin@Example.com",
      email_verified: true,
    });
    const result = await requireAdmin(
      new Request("http://localhost/api", {
        headers: { Authorization: "Bearer good" },
      }),
    );
    expect(isAuthFailure(result)).toBe(false);
    expect(result).toEqual({
      uid: "a1",
      email: "Admin@Example.com",
      authTime: 0,
      emailVerified: true,
    });
  });

  it("returns user when uid is on ADMIN_UIDS even without email", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "VzI1v6Epg8hkiomx0CJ0mPl7ijR2",
      email: undefined,
    });
    const result = await requireAdmin(
      new Request("http://localhost/api", {
        headers: { Authorization: "Bearer good" },
      }),
    );
    expect(isAuthFailure(result)).toBe(false);
    expect(result).toEqual({
      uid: "VzI1v6Epg8hkiomx0CJ0mPl7ijR2",
      email: null,
      authTime: 0,
      emailVerified: false,
    });
  });
});
