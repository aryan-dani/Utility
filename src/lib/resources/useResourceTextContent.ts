"use client";

import { useEffect, useState } from "react";
import { fetchCachedDriveFile, matchCachedDriveFile } from "@/lib/driveFileCache";

const MAX_TEXT_BYTES = 8 * 1024 * 1024;

export function useResourceTextContent({
  isTextFetch,
  resourceId,
  fileUrl,
  driveId,
}: {
  isTextFetch: boolean;
  resourceId: string;
  fileUrl: string;
  driveId: string | null;
}) {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(isTextFetch);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!isTextFetch) {
      queueMicrotask(() => {
        setContent(null);
        setError(false);
        setLoading(false);
      });
      return;
    }

    let cancelled = false;
    const abort = new AbortController();

    function acceptText(text: string) {
      if (new TextEncoder().encode(text).length > MAX_TEXT_BYTES) {
        throw new Error("File too large to preview in-app");
      }
      if (!cancelled) {
        setContent(text);
        setLoading(false);
      }
    }

    async function loadText() {
      setContent(null);
      setLoading(true);
      setError(false);
      try {
        if (driveId) {
          const cached = await matchCachedDriveFile(driveId);
          if (cached) {
            acceptText(await cached.text());
            return;
          }
          let stored: string | null = null;
          try {
            const previewRes = await fetch(
              `/api/resources/text?id=${encodeURIComponent(resourceId)}`,
              { signal: abort.signal },
            );
            if (previewRes.ok) {
              const payload = (await previewRes.json()) as { text?: string };
              if (typeof payload.text === "string" && payload.text.length > 0) {
                stored = payload.text;
              }
            }
          } catch {
            if (abort.signal.aborted || cancelled) return;
          }
          if (stored) {
            acceptText(stored);
            return;
          }
          const blob = await fetchCachedDriveFile(driveId, {
            signal: abort.signal,
            maxBytes: MAX_TEXT_BYTES,
          });
          acceptText(await blob.text());
          return;
        }

        const res = await fetch(fileUrl, {
          signal: abort.signal,
          credentials: "omit",
          redirect: "follow",
        });
        if (!res.ok) throw new Error("Failed to load file");

        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        if (contentType.includes("text/html")) {
          throw new Error("drive interstitial");
        }

        const totalHeader = res.headers.get("content-length");
        const total = totalHeader ? Number(totalHeader) : null;
        if (total !== null && Number.isFinite(total) && total > MAX_TEXT_BYTES) {
          throw new Error("File too large to preview in-app");
        }

        acceptText(await res.text());
      } catch {
        if (abort.signal.aborted || cancelled) return;
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      }
    }

    void loadText();
    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [isTextFetch, fileUrl, resourceId, driveId]);

  return { content, loading, error };
}
