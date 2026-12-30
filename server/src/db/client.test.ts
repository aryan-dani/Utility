import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { closeDb, getPool } from "./client.js";

vi.mock("../lib/env.js", () => ({
  env: () => ({ DATABASE_URL: "postgres://user:pass@127.0.0.1:1/utility" }),
}));

describe("getPool", () => {
  it("handles a dropped connection, idle or checked out, without throwing", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const pool = getPool();
    const client = new EventEmitter();
    pool.emit("connect", client);

    expect(() => client.emit("error", new Error("terminated"))).not.toThrow();
    expect(() => pool.emit("error", new Error("terminated"), client)).not.toThrow();
    expect(log).toHaveBeenCalledTimes(1);

    log.mockRestore();
    await closeDb();
  });
});
