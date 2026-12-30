import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { corsMiddleware } from "./cors.js";

vi.mock("../../lib/env.js", () => ({
  corsOrigins: () => ["https://utilityos.tech"],
}));

function app() {
  const hono = new Hono();
  hono.use("*", corsMiddleware());
  hono.get("/health", (c) => c.text("ok"));
  return hono;
}

describe("corsMiddleware", () => {
  it("lets the site remember a preflight for 7200 seconds", async () => {
    const res = await app().request("/health", {
      method: "OPTIONS",
      headers: {
        Origin: "https://utilityos.tech",
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization",
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://utilityos.tech");
    expect(res.headers.get("Access-Control-Max-Age")).toBe("7200");
  });

  it("still refuses an origin that is not allowed", async () => {
    const res = await app().request("/health", {
      method: "OPTIONS",
      headers: {
        Origin: "https://evil.example",
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization",
      },
    });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});
