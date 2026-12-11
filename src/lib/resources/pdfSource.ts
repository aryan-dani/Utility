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
 * Drive first, then the files-host mirrors. The viewer tries them in order
 * and stays on the first one that answers a range.
 */
export function preferredPdfRangeUrls(options: {
  driveUrl?: string | null;
  filesUrl?: string | null;
  origins?: readonly string[];
}): string[] {
  const urls: string[] = [];
  const drive = options.driveUrl ? stripPdfUrlHash(options.driveUrl) : "";
  if (drive) urls.push(drive);
  if (options.filesUrl) {
    for (const url of candidateFileUrls(options.filesUrl, options.origins)) {
      if (!urls.includes(url)) urls.push(url);
    }
  }
  return urls;
}
