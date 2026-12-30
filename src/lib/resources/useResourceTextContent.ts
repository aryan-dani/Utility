"use client";

import { readMaterial, storeMaterial } from "./deviceCache";
import { preferredPdfRangeUrls } from "./pdfSource";
import { readBytes, stallTimer } from "./stallTimeout";
import { useEffect, useState } from "react";
import { fetchCachedDriveFile, matchCachedDriveFile } from "@/lib/driveFileCache";
import { utilityFetch } from "@/lib/utilityServer";

const MAX_TEXT_BYTES = 8 * 1024 * 1024;
const TEXT_STALL_MS = 8_000;
const FALLBACK_TIMEOUT_MS = 15_000;

async function fetchText(url: string, signal: AbortSignal) {
  const stall = stallTimer(signal, TEXT_STALL_MS);
  try {
    const response = await fetch(url, { signal: stall.signal, credentials: "omit", redirect: "follow" });
    // Drive answers with an HTML interstitial instead of the file.
    if (!response.ok || response.headers.get("content-type")?.toLowerCase().includes("text/html") ||
        Number(response.headers.get("content-length")) > MAX_TEXT_BYTES) {
      void response.body?.cancel().catch(() => {});
      throw new Error("Failed to load file");
    }
    stall.touch();
    return new TextDecoder().decode(await readBytes(response, MAX_TEXT_BYTES, stall.touch));
  } finally {
    stall.clear();
  }
}

export function useResourceTextContent({
  mirrorUrl,
  isTextFetch,
  resourceId,
  fileUrl,
  driveId,
}: {
  mirrorUrl?: string | null;
  isTextFetch: boolean;
  resourceId: string;
  fileUrl: string;
  driveId: string | null;
}) {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(isTextFetch);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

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
        if (mirrorUrl) {
          const key = "text:" + mirrorUrl;
          const storedText = await readMaterial<string>(key);
          if (storedText) return acceptText(storedText);
          for (const url of preferredPdfRangeUrls({ filesUrl: mirrorUrl })) {
            try {
              const text = await fetchText(url, abort.signal);
              acceptText(text);
              void storeMaterial("text", key, text);
              return;
            } catch {
              if (abort.signal.aborted || cancelled) return;
            }
          }
        }
        if (driveId) {
          const cached = await matchCachedDriveFile(driveId);
          if (cached) {
            acceptText(await cached.text());
            return;
          }
          let stored: string | null = null;
          try {
            const homeRes = await utilityFetch(
              `/public/resources/${encodeURIComponent(resourceId)}/text`,
              { public: true, signal: abort.signal, timeoutMs: 8_000 },
            );
            const previewRes =
              homeRes && homeRes.ok
                ? homeRes
                : await fetch(
                    `/api/resources/text?id=${encodeURIComponent(resourceId)}`,
                    { signal: AbortSignal.any([abort.signal, AbortSignal.timeout(FALLBACK_TIMEOUT_MS)]) },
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
            signal: AbortSignal.any([abort.signal, AbortSignal.timeout(FALLBACK_TIMEOUT_MS)]),
            maxBytes: MAX_TEXT_BYTES,
          });
          acceptText(await blob.text());
          return;
        }

        acceptText(await fetchText(fileUrl, abort.signal));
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
  }, [isTextFetch, fileUrl, resourceId, driveId, mirrorUrl, attempt]);

  return { content, loading, error, retry: () => setAttempt((n) => n + 1) };
}
