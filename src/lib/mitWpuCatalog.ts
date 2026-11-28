import {
  BRANCHES,
  SEMESTERS,
  type Branch,
  type Semester,
} from "@/lib/academic/scope";
import {
  getSubjectsFromDB,
  getWorkspaceList,
  type SubjectItem,
} from "@/lib/dataFetcher";
import {
  AIDS_SEM_3_SUBJECTS_2026,
  AIDS_SEM_4_SUBJECTS,
  AIDS_SEM_5_SUBJECTS,
  type SyllabusOfficialSubject,
} from "@/lib/syllabusData";
import {
  MIT_WPU_YEAR,
  branchSlug,
  isJunkSubjectSlug,
  officialAliasSlugs,
  officialCanonicalSlug,
  publicResourceTitles,
  semesterHasIndexableSubjects,
  slugifySubject,
  type MitWpuSemesterPath,
  type MitWpuSubjectPath,
  type PublicResourceTitle,
} from "./mitWpuHelpers";

export * from "./mitWpuHelpers";

export async function loadSemesterCatalog(branch: Branch, semester: Semester) {
  // CI / local builds often lack Firebase Admin credentials. Public pages must
  // still prerender from in-repo AIDS outlines + empty resource titles.
  try {
    const [subjects, workspace] = await Promise.all([
      getSubjectsFromDB(MIT_WPU_YEAR, branch, semester),
      getWorkspaceList(MIT_WPU_YEAR, branch, semester),
    ]);
    return {
      subjects,
      resources: publicResourceTitles(workspace.resources),
      resourceCount: workspace.resources.length,
    };
  } catch {
    return {
      subjects: [] as SubjectItem[],
      resources: [] as PublicResourceTitle[],
      resourceCount: 0,
    };
  }
}

export async function mitWpuSemesterPaths(): Promise<MitWpuSemesterPath[]> {
  const jobs = BRANCHES.flatMap((branch) =>
    SEMESTERS.map(async (semester) => {
      const { subjects } = await loadSemesterCatalog(branch, semester);
      if (!semesterHasIndexableSubjects(branch, semester, subjects)) return null;
      return {
        branch: branchSlug(branch),
        n: String(semester),
      };
    }),
  );
  const results = await Promise.all(jobs);
  return results.filter((entry): entry is MitWpuSemesterPath => entry !== null);
}

export async function mitWpuSubjectPaths(): Promise<MitWpuSubjectPath[]> {
  const params: MitWpuSubjectPath[] = [];

  const aidsBySem: Array<[number, SyllabusOfficialSubject[]]> = [
    [3, AIDS_SEM_3_SUBJECTS_2026],
    [4, AIDS_SEM_4_SUBJECTS],
    [5, AIDS_SEM_5_SUBJECTS],
  ];
  for (const [semester, list] of aidsBySem) {
    for (const subject of list) {
      params.push({
        branch: "aids",
        semester: String(semester),
        subject: officialCanonicalSlug(subject),
      });
    }
  }

  const officialAliasBySem = new Map<number, Set<string>>();
  for (const [semester, list] of aidsBySem) {
    officialAliasBySem.set(
      semester,
      new Set(list.flatMap((subject) => officialAliasSlugs(subject))),
    );
  }

  const scopedLists = await Promise.all(
    BRANCHES.flatMap((branch) =>
      SEMESTERS.map(async (semester) => {
        try {
          const subjects = await getSubjectsFromDB(
            MIT_WPU_YEAR,
            branch,
            semester,
          );
          return { branch, semester, subjects };
        } catch {
          // Build environments without Firebase still get AIDS outline paths.
          return { branch, semester, subjects: [] as SubjectItem[] };
        }
      }),
    ),
  );

  for (const { branch, semester, subjects } of scopedLists) {
    const aliases =
      branch === "AIDS"
        ? officialAliasBySem.get(semester) ?? new Set<string>()
        : new Set<string>();
    for (const subject of subjects) {
      const slug = slugifySubject(subject.name);
      if (!slug || isJunkSubjectSlug(slug)) continue;
      // AIDS Sem 3–5: skip code aliases already covered by official name URLs.
      if (aliases.has(slug)) continue;
      params.push({
        branch: branchSlug(branch),
        semester: String(semester),
        subject: slug,
      });
    }
  }

  const seen = new Set<string>();
  return params.filter((entry) => {
    const key = `${entry.branch}/${entry.semester}/${entry.subject}`;
    if (seen.has(key) || !entry.subject) return false;
    seen.add(key);
    return true;
  });
}
