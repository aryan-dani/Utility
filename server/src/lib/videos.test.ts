import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyReport,
  decodeVideoCursor,
  encodeVideoCursor,
  isVideoPublisherAccount,
  buildVideoRequestInsert,
  bulkOutcome,
  escapeLike,
  fetchYouTubeOEmbed,
  isUniqueViolation,
  matchesAllTokens,
  normalizeVideoQuery,
  upvoteToggle,
  videoQueryTokens,
} from "./videos.js";

describe("video publisher", () => {
  it("allows only the daniaryan212 admin account", () => {
    expect(
      isVideoPublisherAccount(
        { email: "DaniAryan212@gmail.com" },
        true,
      ),
    ).toBe(true);
    expect(
      isVideoPublisherAccount({ email: "anant@example.com" }, true),
    ).toBe(false);
    expect(
      isVideoPublisherAccount({ email: "daniaryan212@gmail.com" }, false),
    ).toBe(false);
    expect(isVideoPublisherAccount({ email: null }, true)).toBe(false);
  });
});

describe("video list cursor", () => {
  it("round-trips the browse keyset and rejects a broken cursor", () => {
    const cursor = encodeVideoCursor({
      upvotes: 0,
      createdAt: new Date("2026-12-15T15:20:00.000Z"),
      id: "400f0db9-1e30-422f-8cdb-30899b362ca7",
    });
    expect(decodeVideoCursor(cursor)).toEqual({
      upvotes: 0,
      createdAt: new Date("2026-12-15T15:20:00.000Z"),
      id: "400f0db9-1e30-422f-8cdb-30899b362ca7",
    });
    expect(decodeVideoCursor("not-a-cursor")).toBeNull();
  });
});

describe("video search text", () => {
  it("keeps short codes and AND-matches tokens", () => {
    expect(videoQueryTokens("unit 3 of ML")).toEqual(["unit", "3", "ml"]);
    expect(videoQueryTokens("OS")).toEqual(["os"]);
    expect(videoQueryTokens("AI")).toEqual(["ai"]);
    expect(videoQueryTokens("a")).toEqual([]);
    const tokens = videoQueryTokens("dbms indexing");
    expect(matchesAllTokens("DBMS indexing lecture", tokens)).toBe(true);
    expect(matchesAllTokens("DBMS lecture", tokens)).toBe(false);
  });

  it("folds NFC so a composed query matches the stored text", () => {
    const query = normalizeVideoQuery("cafe\u0301");
    expect(query).toBe("caf\u00e9");
    expect(matchesAllTokens("Caf\u00e9 notes", videoQueryTokens("cafe\u0301"))).toBe(true);
  });

  it("escapes LIKE wildcards", () => {
    expect(escapeLike("100%_")).toBe("100\\%\\_");
  });
});

describe("video mutations", () => {
  it("maps unique violations, including a wrapped cause", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isUniqueViolation({ cause: { code: "23505" } })).toBe(true);
    expect(isUniqueViolation({ code: "22P02" })).toBe(false);
  });

  it("toggles an upvote off", () => {
    expect(upvoteToggle(false)).toEqual({ remove: false, delta: 1 });
    expect(upvoteToggle(true)).toEqual({ remove: true, delta: -1 });
  });

  it("hides on the third distinct report and ignores a repeat", () => {
    expect(applyReport({ alreadyReported: false, reportCount: 1, status: "visible" })).toEqual({
      reportCount: 2,
      status: "visible",
      changed: true,
    });
    expect(applyReport({ alreadyReported: false, reportCount: 2, status: "visible" })).toEqual({
      reportCount: 3,
      status: "hidden",
      changed: true,
    });
    expect(applyReport({ alreadyReported: true, reportCount: 2, status: "visible" })).toEqual({
      reportCount: 2,
      status: "visible",
      changed: false,
    });
  });

  it("keeps a successful bulk item when another url is a duplicate", () => {
    const results = [
      bulkOutcome("https://youtu.be/dQw4w9WgxcQ", "ok", "row-1"),
      bulkOutcome("https://youtu.be/dQw4w9WgxcQ", "duplicate"),
    ];
    expect(results[0]).toEqual({ url: "https://youtu.be/dQw4w9WgxcQ", id: "row-1" });
    expect(results[1]).toEqual({ url: "https://youtu.be/dQw4w9WgxcQ", error: "duplicate" });
  });

  it("builds a request without catalog columns", () => {
    const row = buildVideoRequestInsert({
      id: "r1",
      userId: "u1",
      academicYear: "2026-2027",
      branch: "AIDS",
      semester: 5,
      topic: "B-trees",
      youtubeUrl: "https://youtu.be/dQw4w9WgxcQ",
    });
    expect(row.status).toBe("open");
    expect(row).not.toHaveProperty("youtubeId");
    expect(row).not.toHaveProperty("title");
    const src = readFileSync(new URL("./videos.ts", import.meta.url), "utf8");
    const fn = src.slice(
      src.indexOf("export async function insertVideoRequest"),
      src.indexOf("export async function listVideoActorIds"),
    );
    expect(fn).toContain("videoRequests");
    expect(fn).not.toContain("videoResources");
  });
});

describe("fetchYouTubeOEmbed", () => {
  it("stores title, channel, and thumbnail and drops the embed html", async () => {
    const fetchImpl = async () => ({
      ok: true,
      json: async () => ({
        title: "  Indexing  ",
        author_name: "Gate Smashers",
        thumbnail_url: "https://i.ytimg.com/vi/dQw4w9WgxcQ/hqdefault.jpg",
        html: "<iframe src=\"https://www.youtube.com/embed/dQw4w9WgxcQ\"></iframe>",
      }),
    });
    const meta = await fetchYouTubeOEmbed("dQw4w9WgxcQ", fetchImpl);
    expect(meta).toEqual({
      title: "Indexing",
      channel: "Gate Smashers",
      thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgxcQ/hqdefault.jpg",
    });
  });

  it("returns null when oEmbed fails or has no title", async () => {
    expect(await fetchYouTubeOEmbed("dQw4w9WgxcQ", async () => ({ ok: false, json: async () => ({}) }))).toBeNull();
    expect(
      await fetchYouTubeOEmbed("dQw4w9WgxcQ", async () => ({ ok: true, json: async () => ({ title: "  " }) })),
    ).toBeNull();
  });

  it("falls back to the ytimg still when the thumbnail is missing", async () => {
    const meta = await fetchYouTubeOEmbed("dQw4w9WgxcQ", async () => ({
      ok: true,
      json: async () => ({ title: "Indexing", author_name: "A" }),
    }));
    expect(meta?.thumbnailUrl).toBe("https://i.ytimg.com/vi/dQw4w9WgxcQ/hqdefault.jpg");
  });
});

describe("video search SQL", () => {
  it("uses trigram similarity and does not stem with english tsvector", () => {
    const src = readFileSync(new URL("../api/routes/videos.ts", import.meta.url), "utf8");
    expect(src).toContain("strict_word_similarity");
    expect(src).toContain("word_similarity");
    expect(src).toContain("videoResources.topic");
    expect(src).not.toContain("to_tsvector");
  });
});
