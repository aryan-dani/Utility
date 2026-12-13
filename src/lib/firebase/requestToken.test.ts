import { describe, expect, it, vi } from "vitest";
import { requestToken } from "./requestToken";

describe("requestToken", () => {
  it("shares concurrent refreshes only for the same user session", async () => {
    const user = { uid: "same-id", getIdToken: vi.fn().mockResolvedValue("first") };
    const anotherSession = { uid: "same-id", getIdToken: vi.fn().mockResolvedValue("second") };
    const first = requestToken(user, true);
    expect(requestToken(user, true)).toBe(first);
    await expect(requestToken(anotherSession, true)).resolves.toBe("second");
    await expect(first).resolves.toBe("first");
    expect(user.getIdToken).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("allows another refresh after a failed refresh", async () => {
    const user = {
      uid: "user",
      getIdToken: vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce("token"),
    };
    await expect(requestToken(user, true)).rejects.toThrow("offline");
    await expect(requestToken(user, true)).resolves.toBe("token");
  });
});
