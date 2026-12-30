import { describe, expect, it } from "vitest";
import { sameNavUser, type NavUser } from "./useNavUserSession";

const user: NavUser = {
  uid: "u1",
  email: "a@b.c",
  displayName: "A",
  photoURL: undefined,
};

describe("sameNavUser", () => {
  it("treats a token refresh as the same user", () => {
    expect(sameNavUser(user, { ...user })).toBe(true);
  });

  it("publishes sign-in, account switches and profile edits", () => {
    expect(sameNavUser(null, user)).toBe(false);
    expect(sameNavUser(user, { ...user, uid: "u2" })).toBe(false);
    expect(sameNavUser(user, { ...user, displayName: "B" })).toBe(false);
  });
});
