export interface AdminSubject {
  id: string;
  name: string;
  branch: string;
  semester: number;
}

export interface AdminResource {
  id: string;
  title: string;
  file_url: string;
  subject_id: string;
  is_indexed?: boolean;
}

export type AdminTab = "overview" | "users" | "manage" | "drive";

export type AdminUser = {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  provider: string;
  branch: string;
  semester: number | null;
  lastActive: string;
  photoURL?: string;
  resourceOpenCount: number;
  lastOpenedTitle: string;
  lastOpenedAt: string;
};

export type TopResource = {
  id: string;
  title: string;
  subject: string;
  opens: number;
  uniqueOpeners: number;
  lastOpenedAt: string;
};

export type ActiveUser = {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  resourceOpenCount: number;
  lastOpenedTitle: string;
  lastOpenedAt: string;
  lastActive: string;
};

export type OverviewStats = {
  userCount: number;
  activeLast7d: number;
  activeLast30d?: number;
  dormant30d?: number;
  neverOpened?: number;
  totalOpens: number;
  filesWithOpens: number;
  usersWithOpens?: number;
  engagementRate?: number;
  activeRate7d?: number;
  avgOpensPerEngaged?: number;
  totalUserOpens?: number;
};

export type BranchCount = { branch: string; count: number };
export type SemesterCount = { semester: string; count: number };
export type ProviderCount = { provider: string; count: number };

export type UserActiveFilter = "all" | "7d" | "30d";

export type UserUsageRow = {
  id: string;
  title: string;
  subject: string;
  count: number;
  lastOpenedAt: string;
};

export const TAB_OPTIONS: { value: AdminTab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "users", label: "Users" },
  { value: "manage", label: "Files" },
  { value: "drive", label: "Drive" },
];

export const USER_ACTIVE_OPTIONS: { value: UserActiveFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "7d", label: "Active 7d" },
  { value: "30d", label: "Active 30d" },
];
