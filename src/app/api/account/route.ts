import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";
import { isAuthFailure, requireRecentUser } from "@/lib/apiAuth";
import { deleteUserFirestoreData } from "@/lib/accountDeletion";
import { enforceUserRateLimit } from "@/lib/rateLimit";
import { purgeServerUser } from "@/lib/utilityServer.server";
import { deadlineResponse } from "@/lib/deadline";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  try {
    const user = await requireRecentUser(request);
    if (isAuthFailure(user)) return user;

    const rate = await enforceUserRateLimit(user.uid, "account-delete", 3, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded" },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } },
      );
    }

    const verifiedEmail = user.emailVerified ? user.email ?? undefined : undefined;
    await deleteUserFirestoreData(adminDb(), user.uid, verifiedEmail ?? null);
    if (!(await purgeServerUser(user.uid, verifiedEmail))) {
      return NextResponse.json(
        { error: "We couldn’t confirm deletion from the home server. Please try again shortly." },
        { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
      );
    }
    // Keep the identity available to retry if any step above fails.
    await adminAuth().deleteUser(user.uid);

    return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const timedOut = deadlineResponse(error);
    if (timedOut) return timedOut;
    console.error("account DELETE", error);
    return NextResponse.json(
      { error: "Failed to delete account" },
      { status: 500 },
    );
  }
}
