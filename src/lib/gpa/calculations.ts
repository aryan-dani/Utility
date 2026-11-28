import { getAidsGpaData } from "@/lib/syllabusData";

export interface GpaSubject {
  id: string;
  name: string;
  credits: number;
}

export interface BranchData {
  name: string;
  totalCredits: number;
  semester: number;
  completed: GpaSubject[];
  finals: GpaSubject[];
}

export interface SemesterEntry {
  sgpa: number;
  credits: number;
  active: boolean;
  completed: boolean;
}

export const COURSE_DATA: Record<string, BranchData> = {
  CORE: {
    name: "Computer Engineering (CORE), CSE workspace",
    totalCredits: 23,
    semester: 4,
    completed: [
      { id: "c_oopl", name: "OOPL", credits: 3 },
      { id: "c_dbmsl", name: "DBMSL", credits: 1 },
      { id: "c_pbl", name: "PBL", credits: 1 },
      { id: "c_cs", name: "CS", credits: 1 },
      { id: "c_ue", name: "UE", credits: 3 },
      { id: "c_ruip", name: "RUIP", credits: 2 },
      { id: "c_iks", name: "IKS", credits: 2 },
    ],
    finals: [
      { id: "c_dbms", name: "DBMS", credits: 3 },
      { id: "c_daa", name: "DAA", credits: 3 },
      { id: "c_ps", name: "PS", credits: 4 },
    ],
  },
  CSF: {
    name: "Cybersecurity & Forensics (CSF)",
    totalCredits: 22,
    semester: 4,
    completed: [
      { id: "csf_dbmsl", name: "DBMS Lab", credits: 1 },
      { id: "csf_osl", name: "OS Lab", credits: 1 },
      { id: "csf_esiot", name: "ES & IoT Lab", credits: 1 },
      { id: "csf_pbl2", name: "PBL-II", credits: 1 },
      { id: "csf_cog", name: "Cognitive Skills", credits: 1 },
      { id: "csf_ruip", name: "Rural Immersion", credits: 2 },
      { id: "csf_iks", name: "IKS", credits: 2 },
      { id: "csf_ue3", name: "UE-III", credits: 3 },
    ],
    finals: [
      { id: "csf_prob", name: "Prob & Stats", credits: 4 },
      { id: "csf_dbms", name: "DBMS", credits: 3 },
      { id: "csf_os", name: "Operating System", credits: 3 },
    ],
  },
  AIDS: {
    name: "AI & Data Science (AIDS), Sem 4",
    totalCredits: 21,
    semester: 4,
    completed: [
      { id: "ai_detl", name: "DET Lab", credits: 1 },
      { id: "ai_aiesl", name: "AI & ES Lab", credits: 1 },
      { id: "ai_pbl2", name: "PBL-II", credits: 1 },
      { id: "ai_ue3", name: "UE-III", credits: 3 },
      { id: "ai_cog", name: "Cognitive Skills", credits: 1 },
      { id: "ai_ruip", name: "Rural Immersion", credits: 1 },
      { id: "ai_iks", name: "IKS", credits: 2 },
    ],
    finals: [
      { id: "ai_prob", name: "Prob & Stats", credits: 4 },
      { id: "ai_det", name: "Data Eng. Tech.", credits: 2 },
      { id: "ai_aies", name: "AI & Expert Sys.", credits: 2 },
      { id: "ai_daa", name: "DAA", credits: 3 },
    ],
  },
  ECE: {
    name: "Electronics & Communication (ECE)",
    totalCredits: 22,
    semester: 4,
    completed: [
      { id: "ece_acal", name: "Analog Circuits Lab", credits: 1 },
      { id: "ece_csfll", name: "Control Systems Lab", credits: 1 },
      { id: "ece_mal", name: "Microcontroller Lab", credits: 1 },
      { id: "ece_ue3", name: "UE-III", credits: 3 },
      { id: "ece_cog", name: "Cognitive Skills", credits: 1 },
      { id: "ece_ruip", name: "Rural Immersion", credits: 1 },
      { id: "ece_iks", name: "IKS", credits: 2 },
    ],
    finals: [
      { id: "ece_aca", name: "Analog Circuits & App.", credits: 3 },
      { id: "ece_cos", name: "Communication Systems", credits: 3 },
      { id: "ece_csfl", name: "Control Systems & Fuzzy Logic", credits: 3 },
      { id: "ece_ma", name: "Microcontroller App.", credits: 3 },
    ],
  },
};

export const DEFAULT_SEMESTERS_DATA: Record<number, SemesterEntry> = {
  1: { sgpa: 0, credits: 20, active: false, completed: false },
  2: { sgpa: 0, credits: 20, active: false, completed: false },
  3: { sgpa: 0, credits: 20, active: false, completed: false },
  4: { sgpa: 0, credits: 21, active: false, completed: false },
  5: { sgpa: 0, credits: 20, active: false, completed: false },
  6: { sgpa: 0, credits: 20, active: false, completed: false },
  7: { sgpa: 0, credits: 20, active: false, completed: false },
  8: { sgpa: 0, credits: 20, active: false, completed: false },
};

export function resolveWorkspaceCourse(
  branch: string,
  semester: number,
  courseKeyOverride: string | null,
): BranchData {
  if (courseKeyOverride && COURSE_DATA[courseKeyOverride]) {
    return COURSE_DATA[courseKeyOverride];
  }
  if (branch === "AIDS") {
    const fromSyllabus = getAidsGpaData(semester);
    if (fromSyllabus) return fromSyllabus as BranchData;
    return COURSE_DATA.AIDS;
  }
  if (branch === "ECE") return COURSE_DATA.ECE;
  return COURSE_DATA.CORE;
}

export function getGradePoint(marks: number): number {
  const clamped = Math.min(100, Math.max(0, marks));
  if (clamped >= 90) return 10;
  if (clamped >= 80) return 9;
  if (clamped >= 70) return 8;
  if (clamped >= 60) return 7;
  if (clamped >= 50) return 6;
  if (clamped >= 40) return 5;
  return 0;
}

export function getThreshold(gp: number): number {
  if (gp === 10) return 90;
  if (gp === 9) return 80;
  if (gp === 8) return 70;
  if (gp === 7) return 60;
  if (gp === 6) return 50;
  if (gp === 5) return 40;
  return 0;
}

export function loadGpaStrategyStorage() {
  let courseKeyOverride: string | null = null;
  let marks: Record<string, number> = {};
  let corrupt = false;
  try {
    const saved = localStorage.getItem("gpa_strategy_v1");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.courseKeyOverride) courseKeyOverride = parsed.courseKeyOverride;
      else if (parsed.branch && COURSE_DATA[parsed.branch] && parsed.branch !== "AIDS") {
        courseKeyOverride = parsed.branch;
      }
      if (parsed.marks) {
        const clamped: Record<string, number> = {};
        for (const [id, v] of Object.entries(parsed.marks as Record<string, number>)) {
          clamped[id] = Math.min(100, Math.max(0, Number(v) || 0));
        }
        marks = clamped;
      }
    }
  } catch (e) {
    console.error("Failed to load GPA data", e);
    corrupt = true;
  }
  return { courseKeyOverride, marks, corrupt };
}

export function loadGpaRoadmapStorage() {
  let semestersData = { ...DEFAULT_SEMESTERS_DATA };
  let targetCGPA = 8.5;
  let targetSemester = 8;
  let corrupt = false;
  try {
    const savedRoadmap = localStorage.getItem("gpa_roadmap_v1");
    if (savedRoadmap) {
      const parsed = JSON.parse(savedRoadmap);
      if (parsed.semestersData) {
        const merged: Record<number, SemesterEntry> = {};
        for (let i = 1; i <= 8; i++) {
          const defaultSem = { sgpa: 0, credits: 20, active: false, completed: false };
          const savedSem = parsed.semestersData[i] || {};
          merged[i] = {
            ...defaultSem,
            ...savedSem,
            completed:
              savedSem.completed !== undefined
                ? savedSem.completed
                : savedSem.sgpa > 0,
          };
        }
        semestersData = merged;
      }
      if (parsed.targetCGPA) targetCGPA = parsed.targetCGPA;
      if (parsed.targetSemester) targetSemester = parsed.targetSemester;
    }
  } catch (e) {
    console.error("Failed to load GPA roadmap data", e);
    corrupt = true;
  }
  return { semestersData, targetCGPA, targetSemester, corrupt };
}
