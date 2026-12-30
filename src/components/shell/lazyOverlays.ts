import { preloadable } from "@/lib/preloadable";

export const CommandPalette = preloadable(() =>
  import("@/components/CommandPalette").then((mod) => mod.default),
);
export const Sheet = preloadable(() => import("@/components/ui/Sheet").then((mod) => mod.Sheet));
export const ScopeSelector = preloadable(() =>
  import("@/components/academic/ScopeSelector").then((mod) => mod.ScopeSelector),
);
