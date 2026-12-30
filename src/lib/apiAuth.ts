import { NextResponse } from "next/server";
import {
  TOKEN_CHECK_TIMEOUT_MS,
  deadlineResponse,
  withDeadline,
} from "@/lib/deadline";
import { adminAuth } from "@/lib/firebaseAdmin";

export type AuthedUser = {
  uid: string;
  email: string | null;
  /** Firebase ID token `auth_time` (seconds since epoch). */
  authTime: number;
  emailVerified?: boolean;
};

/** Play / sensitive actions: token must be from a sign-in in this window. */
export const RECENT_LOGIN_WINDOW_SEC = 5 * 60;

export function getAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS || "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Uid allowlist for Google logins that never expose an email to Firebase. */
export function getAdminUids(): string[] {
  const raw = process.env.ADMIN_UIDS || "";
  return raw
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
}

/** True when email (verified) or uid is on the corresponding allowlist. */
export function isAdminUser(user: {
  uid: string;
  email?: string | null;
  emailVerified?: boolean;
}): boolean {
  if (getAdminUids().includes(user.uid)) return true;
  if (user.emailVerified !== true) return false;
  const email = user.email?.trim().toLowerCase();
  return !!email && getAdminEmails().includes(email);
}

export function isAuthFailure(
  result: AuthedUser | NextResponse,
): result is NextResponse {
  return result instanceof NextResponse;
}

async function verifyBearerToken(
  request: Request,
  checkRevoked = false,
): Promise<AuthedUser | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;

  const token = authHeader.slice(7).trim();
  if (!token) return null;

  try {
    const decoded = await withDeadline(
      adminAuth().verifyIdToken(token, checkRevoked),
      TOKEN_CHECK_TIMEOUT_MS,
      "token",
    );
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
      authTime: typeof decoded.auth_time === "number" ? decoded.auth_time : 0,
      emailVerified: decoded.email_verified === true,
    };
  } catch (error) {
    // A timeout is not a failed sign-in. Callers turn it into 503.
    if (deadlineResponse(error)) throw error;
    return null;
  }
}

function authFailure(error: unknown, fallback: NextResponse): NextResponse {
  return deadlineResponse(error) ?? fallback;
}

/** Verify Firebase ID token from Authorization: Bearer <token>. */
export async function requireUser(
  request: Request,
): Promise<AuthedUser | NextResponse> {
  try {
    const user = await verifyBearerToken(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return user;
  } catch (error) {
    return authFailure(
      error,
      NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    );
  }
}

/** Return the signed-in user when a valid token is present; otherwise null. */
export async function optionalUser(
  request: Request,
): Promise<AuthedUser | null> {
  return verifyBearerToken(request);
}

/** Require a valid token whose `auth_time` is within the recent-login window. */
export async function requireRecentUser(
  request: Request,
): Promise<AuthedUser | NextResponse> {
  let user: AuthedUser | null;
  try {
    user = await verifyBearerToken(request, true);
  } catch (error) {
    return authFailure(
      error,
      NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    );
  }
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const nowSec = Math.floor(Date.now() / 1000);
  if (!user.authTime || nowSec - user.authTime > RECENT_LOGIN_WINDOW_SEC) {
    return NextResponse.json(
      { error: "Recent sign-in required", code: "requires-recent-login" },
      { status: 401 },
    );
  }

  return user;
}

/** Require a signed-in user on the email or uid admin allowlist. */
export async function requireAdmin(
  request: Request,
): Promise<AuthedUser | NextResponse> {
  const user = await requireUser(request);
  if (isAuthFailure(user)) return user;

  if (!isAdminUser(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return user;
}
