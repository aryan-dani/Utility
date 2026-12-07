/** Client copy of the home-server parser, used only to enable the post button. */

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const NOCOOKIE_HOSTS = new Set(["youtube-nocookie.com", "www.youtube-nocookie.com"]);

export function parseYouTubeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) return null;
  if (/^\s*javascript:/i.test(trimmed)) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);

  if (host === "youtu.be") return takeId(parts[0]);
  if (NOCOOKIE_HOSTS.has(host)) {
    if (parts[0] !== "embed") return null;
    return takeId(parts[1]);
  }
  if (!YOUTUBE_HOSTS.has(host)) return null;
  if (parts[0] === "watch") return takeId(url.searchParams.get("v"));
  if (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live" || parts[0] === "v") {
    return takeId(parts[1]);
  }
  if (parts[0] === "results" || parts[0] === "channel" || parts[0] === "playlist") return null;
  return null;
}

function takeId(value: string | null | undefined): string | null {
  if (!value) return null;
  const id = value.trim();
  return ID_RE.test(id) ? id : null;
}

export function nocookieEmbedUrl(youtubeId: string): string {
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0`;
}

export function youtubeWatchUrl(youtubeId: string): string {
  return `https://www.youtube.com/watch?v=${youtubeId}`;
}
