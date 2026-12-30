import { afterEach, describe, expect, it, vi } from "vitest";
import { embedQuery } from "./embed";

describe("embedQuery", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("gives the embedding request a deadline", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({ embedding: { values: [0.1, 0.2] } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(embedQuery("paging")).resolves.toEqual([0.1, 0.2]);
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });
});
