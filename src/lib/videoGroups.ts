export type GroupableVideo = { unit?: string | null };

export function groupVideosByUnit<T extends GroupableVideo>(videos: T[]): {
  groups: Array<{ unit: string; videos: T[] }>;
  ungrouped: T[];
} {
  const buckets = new Map<string, T[]>();
  const ungrouped: T[] = [];
  for (const video of videos) {
    const unit = video.unit?.trim();
    if (!unit) {
      ungrouped.push(video);
      continue;
    }
    const list = buckets.get(unit) ?? [];
    list.push(video);
    buckets.set(unit, list);
  }
  const groups = [...buckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
    .map(([unit, rows]) => ({ unit, videos: rows }));
  return { groups, ungrouped };
}
