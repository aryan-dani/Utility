import { deadlineResponse } from "@/lib/deadline";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getWorkspaceList, fetchWorkspaceListRaw } from "@/lib/dataFetcher";
import { resolveWorkspace } from "@/lib/workspace";

/**
 * Shared catalog for a year/branch/semester — identical for every student.
 * Public + CDN-cached; the Resources UI is also public (no AuthGate).
 */
export const dynamic = "force-dynamic";

const PUBLIC_CATALOG_CACHE =
  "public, s-maxage=60, stale-while-revalidate=300";

function isQuotaExhausted(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: number | string; details?: string; message?: string };
  const code = err.code;
  if (code === 8 || code === "8" || code === "resource-exhausted") return true;
  const text = `${err.details ?? ""} ${err.message ?? ""}`;
  return /RESOURCE_EXHAUSTED|Quota exceeded/i.test(text);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const { academicYear, branch, semester } = resolveWorkspace({
      year: searchParams.get("year"),
      branch: searchParams.get("branch"),
      semester: searchParams.get("semester"),
    });

    const isBust = searchParams.has("bust") || searchParams.has("v");
    const { resources, syllabusUrl, updatedAt } = isBust
      ? await fetchWorkspaceListRaw(academicYear, branch, semester)
      : await getWorkspaceList(academicYear, branch, semester);

    const body = JSON.stringify({ resources, syllabusUrl, updatedAt });
    const etag = `W/"${createHash("sha256").update(body).digest("base64url")}"`;
    if (!isBust && request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers: { ETag: etag, "Cache-Control": PUBLIC_CATALOG_CACHE } });
    }
    return new NextResponse(
      body,
      {
        headers: {
          ETag: etag,
          "Content-Type": "application/json",
          // Clients compare updatedAt and background-refetch; keep CDN short so
          // Drive uploads (plus revalidateTag) show up without manual cache bumps.
          "Cache-Control": isBust
            ? "public, s-maxage=60, stale-while-revalidate=300"
            : PUBLIC_CATALOG_CACHE,
          ...(updatedAt ? { "X-Catalog-Updated-At": updatedAt } : {}),
        },
      },
    );
  } catch (error: unknown) {
    const timedOut = deadlineResponse(error);
    if (timedOut) return timedOut;
    console.error("Error fetching resources:", error);
    if (isQuotaExhausted(error)) {
      return NextResponse.json(
        {
          error:
            "Resources are temporarily unavailable (database quota). Try again later.",
        },
        {
          status: 503,
          headers: {
            "Retry-After": "300",
            "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30",
          },
        },
      );
    }
    return NextResponse.json(
      { error: "Failed to fetch resources" },
      { status: 500 },
    );
  }
}
