export type TimerMode = "work" | "break" | "longBreak";

export type SoundscapeId = "none" | "lofi" | "rain" | "cafe";

export interface FocusLog {
  date: string; // YYYY-MM-DD
  minutes: number;
}

export const MIN_DURATION_MINUTES = 1;
export const MAX_DURATION_MINUTES = 180;

export const SOUNDSCAPE_URLS: Record<Exclude<SoundscapeId, "none">, string> = {
  lofi: "https://raw.githubusercontent.com/Saumya-patel-31/Moodmap/main/public/audio/lofi.mp3",
  rain: "https://raw.githubusercontent.com/stu442/pomodoro-web/main/public/sounds/rain.mp3",
  cafe: "https://raw.githubusercontent.com/stu442/pomodoro-web/main/public/sounds/coffeeshop.mp3",
};

export function sanitizeDuration(value: number | string): number {
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed)) return MIN_DURATION_MINUTES;
  return Math.min(MAX_DURATION_MINUTES, Math.max(MIN_DURATION_MINUTES, parsed));
}

export function getDurationSeconds(
  mode: TimerMode,
  workTime: number | string,
  breakTime: number | string,
  longBreakTime: number | string,
): number {
  if (mode === "work") return sanitizeDuration(workTime) * 60;
  if (mode === "break") return sanitizeDuration(breakTime) * 60;
  return sanitizeDuration(longBreakTime) * 60;
}

export function formatTime(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds)
    ? Math.min(MAX_DURATION_MINUTES * 60, Math.max(0, Math.floor(seconds)))
    : 0;
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}
