import { filesOrigins } from "@/lib/utilityServer";

/** Drop a #page= fragment so pdf.js can issue range requests against the file. */
export function stripPdfUrlHash(url: string): string {
  const hash = url.indexOf("#");
  return hash === -1 ? url : url.slice(0, hash);
}

/**
 * Same mirror path on every files host, used when the Drive download is unavailable.
 */
export function candidateFileUrls(
  sourceUrl: string,
  origins: readonly string[] = filesOrigins(),
): string[] {
  const clean = stripPdfUrlHash(sourceUrl);
  try {
    const url = new URL(clean);
    const pathAndQuery = `${url.pathname}${url.search}`;
    const known = origins.some((origin) => {
      try {
        return new URL(origin).host === url.host;
      } catch {
        return false;
      }
    });
    if (!known) return [clean];
    const urls = origins.map(
      (origin) => `${origin.replace(/\/$/, "")}${pathAndQuery}`,
    );
    return [...new Set(urls)];
  } catch {
    return [clean];
  }
}

/**
 * Files-host mirrors, in order. Drive is omitted unless the caller has already
 * confirmed the browser can read that URL. A Drive download with no
 * Access-Control-Allow-Origin fails the fetch and leaves the viewer blank.
 */
export function preferredPdfRangeUrls(options: {
  driveUrl?: string | null;
  filesUrl?: string | null;
  /** Include the Drive URL. Leave false when Drive does not send CORS. */
  includeDrive?: boolean;
  origins?: readonly string[];
}): string[] {
  const urls: string[] = [];
  if (options.filesUrl) {
    for (const url of candidateFileUrls(options.filesUrl, options.origins)) {
      if (!urls.includes(url)) urls.push(url);
    }
  }
  if (options.includeDrive && options.driveUrl) {
    const drive = stripPdfUrlHash(options.driveUrl);
    if (drive && !urls.includes(drive)) urls.push(drive);
  }
  return urls;
}
