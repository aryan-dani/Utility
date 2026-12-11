import { filesOrigins } from "@/lib/utilityServer";

/** Drop a #page= fragment so pdf.js can issue range requests against the file. */
export function stripPdfUrlHash(url: string): string {
  const hash = url.indexOf("#");
  return hash === -1 ? url : url.slice(0, hash);
}

/**
 * Same mirror path on every files host. The viewer races them and keeps the
 * first one that can open the document.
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
