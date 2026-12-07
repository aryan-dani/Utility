import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../../..");

function walkRouteFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkRouteFiles(full));
    else if (entry === "route.ts" || entry === "route.js") out.push(full);
  }
  return out;
}

describe("videos stay on the home server", () => {
  it("has no Vercel videos route and no oEmbed from an API route", () => {
    expect(existsSync(join(ROOT, "src/app/api/videos"))).toBe(false);
    expect(existsSync(join(ROOT, "src/middleware.ts"))).toBe(false);
    const hits: string[] = [];
    for (const file of walkRouteFiles(join(ROOT, "src/app/api"))) {
      const source = readFileSync(file, "utf8");
      if (source.includes("youtube.com/oembed")) {
        hits.push(relative(ROOT, file).replace(/\\/g, "/"));
      }
    }
    expect(hits).toEqual([]);
  });

  it("calls the home API directly", () => {
    const source = readFileSync(join(ROOT, "src/lib/videosApi.ts"), "utf8");
    expect(source).toContain('path.startsWith("/v1/videos")');
    expect(source).not.toContain("/api/videos");
    expect(source).not.toContain("youtube.com/oembed");
  });

  it("updates video filters with replaceState and without the Next router", () => {
    const source = readFileSync(
      join(ROOT, "src/components/videos/VideosClient.tsx"),
      "utf8",
    );
    expect(source).toContain("window.history.replaceState");
    expect(source).not.toContain("useRouter");
    expect(source).not.toContain("router.replace(");
  });
});
