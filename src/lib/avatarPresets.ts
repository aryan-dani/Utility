export interface AvatarPreset {
  emoji: string;
  label: string;
  start: string;
  end: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { emoji: "🎓", label: "Scholar", start: "#1c1c1e", end: "#3a3a3c" },
  { emoji: "💻", label: "Developer", start: "#2c2c2e", end: "#48484a" },
  { emoji: "🧠", label: "Thinker", start: "#3a3a3c", end: "#636366" },
  { emoji: "🎒", label: "Learner", start: "#48484a", end: "#8e8e93" },
  { emoji: "⚡", label: "Spark", start: "#636366", end: "#aeaeb2" },
  { emoji: "🎯", label: "Focus", start: "#8e8e93", end: "#c7c7cc" },
  { emoji: "📚", label: "Books", start: "#aeaeb2", end: "#e5e5ea" },
  { emoji: "♟️", label: "Pawn", start: "#c7c7cc", end: "#f2f2f7" },
  { emoji: "👥", label: "Collab", start: "#111111", end: "#444444" },
  { emoji: "🛡️", label: "Guard", start: "#000000", end: "#333333" },
  { emoji: "⚙️", label: "Builder", start: "#212121", end: "#424242" },
  { emoji: "🐼", label: "Panda", start: "#1a1a1a", end: "#2a2a2a" },
];

export function generateAvatarDataUrl(
  emoji: string,
  gradientStart: string,
  gradientEnd: string,
): string {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:${gradientStart};stop-opacity:1" />
          <stop offset="100%" style="stop-color:${gradientEnd};stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="30" fill="url(#grad)" />
      <text x="50%" y="62%" font-size="52" text-anchor="middle" dominant-baseline="middle" filter="grayscale(100%) brightness(0.95) contrast(1.05)">${emoji}</text>
    </svg>
  `.trim();
  if (typeof window !== "undefined") {
    return `data:image/svg+xml;base64,${window.btoa(unescape(encodeURIComponent(svg)))}`;
  }
  return "";
}
