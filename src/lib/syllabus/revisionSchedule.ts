const DAY_MS = 86_400_000;
export const REVISION_MINUTES_PER_UNIT = 45;

type RevisionUnit = { id: string; title: string };
type RevisionSession = RevisionUnit & { minutes: number };
type RevisionDay = { date: string; sessions: RevisionSession[] };

function dateInMs(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date.getTime();
}

export function buildRevisionSchedule(
  units: readonly RevisionUnit[],
  today: string,
  exam: string,
  minutesPerDay: number,
): { days: RevisionDay[]; unscheduledMinutes: number } | null {
  const start = dateInMs(today);
  const end = dateInMs(exam);
  if (start === null || end === null || end <= start ||
      !Number.isInteger(minutesPerDay) || minutesPerDay < 15 || minutesPerDay > 480) return null;

  const days: RevisionDay[] = [];
  let minutesScheduled = 0;
  let date = start;
  let currentDay: RevisionDay | undefined;
  let dayRemaining = 0;
  for (const unit of units) {
    let remaining = REVISION_MINUTES_PER_UNIT;
    while (remaining > 0) {
      if (dayRemaining === 0) {
        if (date >= end) {
          return { days, unscheduledMinutes: units.length * REVISION_MINUTES_PER_UNIT - minutesScheduled };
        }
        currentDay = { date: new Date(date).toISOString().slice(0, 10), sessions: [] };
        days.push(currentDay);
        dayRemaining = minutesPerDay;
        date += DAY_MS;
      }
      const minutes = Math.min(dayRemaining, remaining);
      currentDay?.sessions.push({ ...unit, minutes });
      dayRemaining -= minutes;
      remaining -= minutes;
      minutesScheduled += minutes;
    }
  }
  return { days, unscheduledMinutes: 0 };
}
