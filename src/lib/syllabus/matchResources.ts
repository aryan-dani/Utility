import { parseUnitKey } from "@/lib/resourceGroups";
import { isSubjectMatch } from "@/lib/subjectMatcher";
import type { ResourceItemExt } from "@/lib/syllabus/types";

export function computeMatchingResources(
  moduleTitle: string,
  moduleDesc: string,
  subjectName: string,
  resources: ResourceItemExt[],
): ResourceItemExt[] {
  const pool = resources.filter((r) => isSubjectMatch(r.subject_name, subjectName));
  if (pool.length === 0) return [];

  const moduleUnit = parseUnitKey(moduleTitle);

  const titleWords = moduleTitle
    .toLowerCase()
    .replace(/unit\s+[ivx\d]+/gi, "")
    .replace(/[^\w\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 3);

  const descWords = moduleDesc
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 3);

  const keywords = Array.from(new Set([...titleWords, ...descWords]));

  const scored: Array<{ resource: ResourceItemExt; score: number }> = [];
  for (const resource of pool) {
    const rTitle = resource.title.toLowerCase();
    let score = 0;
    if (moduleUnit) {
      const resourceUnit = parseUnitKey(resource.title);
      if (resourceUnit && resourceUnit.num === moduleUnit.num) {
        score += 5;
      }
    }
    for (const word of keywords) {
      if (rTitle.includes(word)) score += 1;
    }
    if (score > 0) scored.push({ resource, score });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.resource);
}
