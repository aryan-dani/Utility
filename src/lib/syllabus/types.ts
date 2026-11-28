import type { ResourceItem } from "@/lib/dataFetcher";
import type { SyllabusModule } from "@/lib/syllabusData";

export type SyllabusModuleStatus = "not-started" | "in-progress" | "mastered";

export interface ResourceItemExt extends ResourceItem {
  subject_name: string;
}

export interface SyllabusDisplaySubject {
  id: string;
  name: string;
  branch: string;
  semester: number;
  code: string;
  type: string;
  credits: number;
  modules: SyllabusModule[];
}
