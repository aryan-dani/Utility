import { afterEach, describe, expect, it, vi } from "vitest";
import { isFirebaseClientConfigured } from "./app";

describe("isFirebaseClientConfigured", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is false when the public Firebase values are missing", () => {
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_APP_ID", "");
    expect(isFirebaseClientConfigured()).toBe(false);
  });

  it("is true when the public Firebase values are set", () => {
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "test-api-key");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "utility-test");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_APP_ID", "1:123:web:abc");
    expect(isFirebaseClientConfigured()).toBe(true);
  });
});
