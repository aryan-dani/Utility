"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { preload } from "react-dom";
import { nativeFileUrl } from "@/lib/utilityServer";
import { usePathname, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { AnimatePresence } from "framer-motion";
import {
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Folder,
  HardDrive,
  Search,
} from "lucide-react";
import type { ResourceItem } from "@/lib/dataFetcher";
import { useAcademicStore } from "@/store/academicStore";
import { isSubjectMatch } from "@/lib/subjectMatcher";
import { notify } from "@/lib/toast";
import ResourceSection from "@/components/resources/ResourceSection";
import { cleanResourceTitle } from "@/lib/titleUtils";
import { NotesDisclaimer } from "@/components/NotesDisclaimer";
import { isDatasetResource } from "@/lib/resourceLinks";
import {
  findAssignmentSiblings,
  folderIdForResource,
  folderLabelFromId,
  folderScopeSubject,
  groupByAssignment,
  groupByUnit,
  groupByYear,
  subjectFolderScope,
  subjectSummaryCounts,
} from "@/lib/resourceGroups";
import {
  buildResourcesHref,
  parseResourceFilter,
  parseResourceFolder,
  resolveSubjectName,
  subjectToSlug,
  type ResourceFilter,
} from "@/lib/resourceUrl";
import {
  filterLabel,
  isAssignmentCategory,
} from "@/lib/resources/filters";
import {
  getRecentResources,
  pushRecentResource,
  type RecentResource,
} from "@/lib/recentResources";
import {
  getFavoriteResources,
  removeFavoriteResource,
  toggleFavoriteResource,
  type FavoriteResource,
} from "@/lib/favoriteResources";
import { getReadingProgress } from "@/lib/readingProgress";
import { listCachedDriveFileIds } from "@/lib/driveFileCache";
import { useWorkspaceResources } from "@/lib/useWorkspaceResources";
import { LEGACY_ACADEMIC_YEAR } from "@/lib/workspace";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { NeedsConnection, useOnline } from "@/components/NeedsConnection";
import PageSkeleton from "@/components/PageSkeleton";
import type { RAGSearchResult } from "@/lib/ragSearch";
import { VaultBreadcrumb } from "@/components/resources/VaultBreadcrumb";
import { SubjectSidebar } from "@/components/resources/SubjectSidebar";
import { QuickAccessStrips } from "@/components/resources/QuickAccessStrips";
import { VaultFilterHeader } from "@/components/resources/VaultFilterHeader";
import { ContentMatchGrid } from "@/components/resources/ContentMatchGrid";
import { loadPdfRuntime } from "@/lib/resources/pdfRuntime";

const ResourceViewer = dynamic(() => import("./ResourceViewer"), { ssr: false });
const SummaryModal = dynamic(() => import("./SummaryModal"), { ssr: false });
const QASubjectTab = dynamic(() => import("./qa/QASubjectTab"), { ssr: false });

export default function ResourcesClient() {
  const online = useOnline();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchQuery = useAcademicStore((s) => s.searchQuery);
  const setSearchQuery = useAcademicStore((s) => s.setSearchQuery);
  const aiSearchQuery = useAcademicStore((s) => s.aiSearchQuery);
  const setAiSearchQuery = useAcademicStore((s) => s.setAiSearchQuery);
  const deferredSearch = useDeferredValue(searchQuery);

  const {
    resources,
    loading: catalogLoading,
    error: catalogError,
    retry: retryCatalog,
    academicYear,
    branch,
    semester,
  } = useWorkspaceResources();

  const urlSlug = searchParams.get("subject");
  const urlFilterParam = searchParams.get("filter");
  const urlFolderParam = searchParams.get("folder");
  const urlViewParam = searchParams.get("view");
  const urlPageParam = searchParams.get("page");

  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<ResourceFilter>("all");
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [scrollToFolderId, setScrollToFolderId] = useState<string | null>(null);
  const [viewerResource, setViewerResource] = useState<ResourceItem | null>(
    null,
  );
  const [viewerPage, setViewerPage] = useState<number | null>(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [recentResources, setRecentResources] = useState<RecentResource[]>([]);
  const [favoriteResources, setFavoriteResources] = useState<
    FavoriteResource[]
  >([]);
  const [offlineDriveIds, setOfflineDriveIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [summarizingResource, setSummarizingResource] =
    useState<ResourceItem | null>(null);
  const [contentResults, setContentResults] = useState<RAGSearchResult[]>([]);
  const [isSearchingContent, setIsSearchingContent] = useState(false);
  const [isSubjectPending, setIsSubjectPending] = useState(false);

  const scopeKey = `${academicYear}:${branch}:${semester}`;
  const didHydrateFromUrlRef = useRef(false);
  const didOpenInitialViewRef = useRef(false);
  const lastUserSubjectRef = useRef<string | null>(null);
  const suppressFolderScrollRef = useRef(false);
  const subjectPendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const searchRequestIdRef = useRef(0);

  const resourceById = useMemo(
    () => new Map(resources.map((r) => [r.id, r])),
    [resources],
  );

  const subjectsMap = useMemo(
    () =>
      resources.reduce(
        (acc, resource) => {
          if (!acc[resource.subject_name]) acc[resource.subject_name] = [];
          acc[resource.subject_name].push(resource);
          return acc;
        },
        {} as Record<string, ResourceItem[]>,
      ),
    [resources],
  );

  const subjectNames = useMemo(
    () => Object.keys(subjectsMap).sort(),
    [subjectsMap],
  );

  const filteredSubjectNames = useMemo(() => {
    if (!deferredSearch.trim()) return subjectNames;
    const q = deferredSearch.toLowerCase();
    return subjectNames.filter((name) => {
      const subjResources = subjectsMap[name] ?? [];
      return (
        name.toLowerCase().includes(q) ||
        isSubjectMatch(name, deferredSearch) ||
        subjResources.some((r) => r.title.toLowerCase().includes(q))
      );
    });
  }, [subjectNames, subjectsMap, deferredSearch]);

  useEffect(() => {
    return () => {
      if (subjectPendingTimerRef.current) {
        clearTimeout(subjectPendingTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      setRecentResources(getRecentResources());
      setFavoriteResources(getFavoriteResources());
    });
    let cancelled = false;
    function refreshOfflineFiles() {
      void listCachedDriveFileIds().then((ids) => {
        if (!cancelled) setOfflineDriveIds(ids);
      }).catch(() => {});
    }
    refreshOfflineFiles();
    window.addEventListener("utility-offline-files-changed", refreshOfflineFiles);
    return () => {
      cancelled = true;
      window.removeEventListener("utility-offline-files-changed", refreshOfflineFiles);
    };
  }, [viewerResource?.id]);

  // Reset scope state when workspace scope changes.
  useEffect(() => {
    didHydrateFromUrlRef.current = false;
    lastUserSubjectRef.current = null;
    didOpenInitialViewRef.current = false;
    queueMicrotask(() => {
      setSelectedFilter("all");
      setActiveFolderId(null);
      setScrollToFolderId(null);
      setViewerResource(null);
    });
  }, [scopeKey]);

  const syncUrl = useCallback(
    (next: {
      subject?: string | null;
      filter?: ResourceFilter;
      view?: string | null;
      folder?: string | null;
    }) => {
      const params = new URLSearchParams(window.location.search);
      params.set("year", academicYear);
      params.set("branch", branch);
      params.set("semester", String(semester));

      const subject =
        next.subject !== undefined ? next.subject : selectedSubject;
      const filter = next.filter !== undefined ? next.filter : selectedFilter;
      const view =
        next.view !== undefined ? next.view : (viewerResource?.id ?? null);
      const folder = next.folder !== undefined ? next.folder : activeFolderId;

      if (subject) params.set("subject", subjectToSlug(subject));
      else params.delete("subject");

      if (filter && filter !== "all") params.set("filter", filter);
      else params.delete("filter");

      if (folder) params.set("folder", folder);
      else params.delete("folder");

      if (view !== params.get("view")) params.delete("page");
      if (view) params.set("view", view);
      else params.delete("view");

      const current = new URLSearchParams(window.location.search);
      current.set("year", academicYear);
      current.set("branch", branch);
      current.set("semester", String(semester));
      if (
        current.get("subject") === params.get("subject") &&
        current.get("filter") === params.get("filter") &&
        current.get("folder") === params.get("folder") &&
        current.get("view") === params.get("view") &&
        current.get("year") === params.get("year") &&
        current.get("branch") === params.get("branch") &&
        current.get("semester") === params.get("semester")
      ) {
        return;
      }

      const nextQs = params.toString();
      const nextUrl = nextQs ? `${pathname}?${nextQs}` : pathname;
      // Keep subject/filter changes in place via History API to avoid remounting the catch-all page.
      if (view && !current.get("view") && !window.history.state?.utilityReader) {
        window.history.pushState({ utilityReader: true }, "", nextUrl);
      } else {
        window.history.replaceState(window.history.state, "", nextUrl);
      }
    },
    [
      academicYear,
      branch,
      semester,
      selectedSubject,
      selectedFilter,
      activeFolderId,
      viewerResource?.id,
      pathname,
    ],
  );

  // Sync subject, filter, and folder from catalog & URL params cleanly in effect.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (subjectNames.length === 0) {
        setSelectedSubject(null);
        return;
      }
      if (filteredSubjectNames.length === 0) {
        return;
      }

      const fromLiveUrl = resolveSubjectName(urlSlug, filteredSubjectNames);
      const userPick = lastUserSubjectRef.current;

      if (userPick) {
        if (filteredSubjectNames.includes(userPick)) {
          setSelectedSubject(userPick);
          if (fromLiveUrl === userPick || subjectToSlug(userPick) === urlSlug) {
            lastUserSubjectRef.current = null;
          }
        } else {
          lastUserSubjectRef.current = null;
        }
        return;
      }

      if (!didHydrateFromUrlRef.current) {
        didHydrateFromUrlRef.current = true;
        const target = fromLiveUrl || filteredSubjectNames[0];
        setSelectedSubject(target);
        setSelectedFilter(parseResourceFilter(urlFilterParam));
        const urlFolder = parseResourceFolder(urlFolderParam);
        if (urlFolder) {
          setActiveFolderId(urlFolder);
          setScrollToFolderId(urlFolder);
        }
        return;
      }

      if (fromLiveUrl) {
        setSelectedSubject(fromLiveUrl);
        setSelectedFilter(parseResourceFilter(urlFilterParam));
      } else if (
        !selectedSubject ||
        !filteredSubjectNames.includes(selectedSubject)
      ) {
        setSelectedSubject(filteredSubjectNames[0]);
        setSelectedFilter("all");
        setActiveFolderId(null);
      }
    });
    return () => cancelAnimationFrame(id);
  }, [
    subjectNames,
    filteredSubjectNames,
    urlSlug,
    urlFilterParam,
    urlFolderParam,
    selectedSubject,
  ]);

  useEffect(() => {
    const urlFolder = parseResourceFolder(urlFolderParam);
    const fromUser = suppressFolderScrollRef.current;
    if (fromUser) suppressFolderScrollRef.current = false;

    const id = requestAnimationFrame(() => {
      if (!urlFolder) {
        setActiveFolderId(null);
        if (!fromUser) setScrollToFolderId(null);
      } else if (selectedSubject) {
        const scope = folderScopeSubject(urlFolder);
        const subjectScope = subjectFolderScope(selectedSubject);
        if (scope && scope !== subjectScope) {
          setActiveFolderId(null);
          if (!fromUser) setScrollToFolderId(null);
        } else {
          setActiveFolderId(urlFolder);
          if (!fromUser) setScrollToFolderId(urlFolder);
        }
      } else {
        setActiveFolderId(urlFolder);
        if (!fromUser) setScrollToFolderId(urlFolder);
      }
    });
    return () => cancelAnimationFrame(id);
  }, [urlFolderParam, selectedSubject]);

  // Clamp invalid category filter cleanly when switching subjects.
  const effectiveSelectedFilter = useMemo(() => {
    if (
      !selectedSubject ||
      selectedFilter === "all" ||
      selectedFilter === "social"
    ) {
      return selectedFilter;
    }
    const items = subjectsMap[selectedSubject] ?? [];
    const hasItems =
      selectedFilter === "question-bank"
        ? items.some(
            (r) =>
              r.category === "question-bank" ||
              r.category === "solved-question-bank",
          )
        : selectedFilter === "writeup" || selectedFilter === "codes"
          ? items.some(
              (r) => isAssignmentCategory(r.category) || isDatasetResource(r),
            )
          : items.some((r) => r.category === selectedFilter);
    return hasItems ? selectedFilter : "all";
  }, [selectedSubject, selectedFilter, subjectsMap]);

  // Open initial deep-linked ?view= resource safely in useEffect (no render-time side effects).
  useEffect(() => {
    if (didOpenInitialViewRef.current || !urlViewParam) return;
    const match = resourceById.get(urlViewParam);
    if (!match) return;
    didOpenInitialViewRef.current = true;

    const pageNum = urlPageParam ? Number(urlPageParam) : NaN;
    const fromQuery =
      Number.isFinite(pageNum) && pageNum > 0 ? pageNum : null;
    const resumePage = fromQuery ?? getReadingProgress(match.id);

    queueMicrotask(() => {
      setViewerResource(match);
      setViewerPage(resumePage);
      setRecentResources(
        pushRecentResource(match, {
          academicYear,
          branch,
          semester,
          page: resumePage,
        }),
      );
      if (match.subject_name) {
        lastUserSubjectRef.current = match.subject_name;
        setSelectedSubject(match.subject_name);
      }
      const folder = folderIdForResource(match);
      if (folder) setActiveFolderId(folder);
    });

    void import("@/lib/activity").then(({ logResourceOpen }) => {
      logResourceOpen({
        id: match.id,
        title: match.title,
        subject: match.subject_name,
      });
    });
  }, [
    urlViewParam,
    urlPageParam,
    resourceById,
    academicYear,
    branch,
    semester,
  ]);

  const selectSubject = useCallback(
    (
      subjectName: string,
      opts?: { filter?: ResourceFilter; fromUser?: boolean },
    ) => {
      const filter = opts?.filter ?? "all";
      const fromUser = opts?.fromUser ?? true;

      if (fromUser) {
        lastUserSubjectRef.current = subjectName;
        setIsSubjectPending(true);
        if (subjectPendingTimerRef.current) {
          clearTimeout(subjectPendingTimerRef.current);
        }
        subjectPendingTimerRef.current = setTimeout(
          () => setIsSubjectPending(false),
          120,
        );
      }

      setSelectedSubject(subjectName);
      setSelectedFilter(filter);
      setActiveFolderId(null);
      setViewerResource(null);
      syncUrl({ subject: subjectName, filter, view: null, folder: null });
    },
    [syncUrl],
  );

  const handleJumpSubject = useCallback((subjectName: string) => {
    lastUserSubjectRef.current = subjectName;
    setSelectedSubject(subjectName);
  }, []);

  const favoriteIds = useMemo(
    () => new Set(favoriteResources.map((f) => f.id)),
    [favoriteResources],
  );

  const handleFavorite = useCallback(
    (item: ResourceItem) => {
      const wasFavorite = favoriteIds.has(item.id);
      const next = toggleFavoriteResource(item, {
        academicYear,
        branch,
        semester,
      });
      setFavoriteResources(next);
      const title = cleanResourceTitle(item.title);
      if (!wasFavorite) {
        notify.star(title);
      } else {
        notify.unstar(title, {
          onUndo: () => {
            const restored = toggleFavoriteResource(item, {
              academicYear,
              branch,
              semester,
            });
            setFavoriteResources(restored);
            notify.star(title);
          },
        });
      }
    },
    [academicYear, branch, semester, favoriteIds],
  );

  const handleUnfavorite = useCallback(
    (id: string, title: string) => {
      const snapshot = favoriteResources.find((f) => f.id === id);
      const next = removeFavoriteResource(id);
      setFavoriteResources(next);
      notify.unstar(cleanResourceTitle(title), {
        onUndo: () => {
          if (!snapshot) return;
          const restored = toggleFavoriteResource(
            {
              id: snapshot.id,
              title: snapshot.title,
              subject_name: snapshot.subject_name,
              category: snapshot.category as ResourceItem["category"],
              file_url: snapshot.file_url,
            },
            {
              academicYear: snapshot.academic_year,
              branch: snapshot.branch,
              semester: snapshot.semester,
            },
          );
          setFavoriteResources(restored);
          notify.star(cleanResourceTitle(title));
        },
      });
    },
    [favoriteResources],
  );

  useEffect(() => {
    if (!selectedSubject) return;
    if (
      lastUserSubjectRef.current &&
      lastUserSubjectRef.current !== selectedSubject
    ) {
      return;
    }
    syncUrl({
      subject: selectedSubject,
      filter: effectiveSelectedFilter,
      view: viewerResource?.id ?? null,
      folder: activeFolderId,
    });
  }, [
    selectedSubject,
    effectiveSelectedFilter,
    viewerResource?.id,
    activeFolderId,
    syncUrl,
  ]);

  const openResource = useCallback(
    (item: ResourceItem, page?: number | null) => {
      didOpenInitialViewRef.current = true;
      if (item.native?.ext === "pdf") void loadPdfRuntime().catch(() => {});
      lastUserSubjectRef.current = item.subject_name;
      setSelectedSubject(item.subject_name);
      const folder = folderIdForResource(item);
      if (folder) setActiveFolderId(folder);
      setViewerResource(item);
      const explicit = page && page > 0 ? page : null;
      const saved = explicit ? null : getReadingProgress(item.id);
      setViewerPage(explicit ?? saved);
      if (item.native?.firstPage && (explicit ?? saved ?? 1) === 1) {
        const preview = nativeFileUrl(item.id, `${item.native.hash}-first-v1`, item.native.preview?.format ?? "jpg");
        if (preview) preload(preview, { as: "image", fetchPriority: "high" });
      }
      setRecentResources(
        pushRecentResource(item, {
          academicYear,
          branch,
          semester,
          page: explicit ?? saved,
        }),
      );
      void import("@/lib/activity").then(({ logResourceOpen }) => {
        logResourceOpen({
          id: item.id,
          title: item.title,
          subject: item.subject_name,
        });
      });
    },
    [academicYear, branch, semester],
  );

  const shareResource = useCallback(
    async (item: ResourceItem) => {
      const href = buildResourcesHref({
        academicYear,
        branch,
        semester,
        subject: item.subject_name,
        view: item.id,
        folder: folderIdForResource(item),
      });
      const url =
        typeof window !== "undefined"
          ? `${window.location.origin}${href}`
          : href;
      try {
        await navigator.clipboard.writeText(url);
        notify.success("Link copied", {
          description: cleanResourceTitle(item.title),
          id: "resources-share-link",
        });
      } catch {
        notify.error("Could not copy link", { id: "resources-share-link" });
      }
    },
    [academicYear, branch, semester],
  );

  useEffect(() => {
    function restoreReader() {
      const params = new URLSearchParams(window.location.search);
      const id = params.get("view");
      const item = id ? resourceById.get(id) : null;
      const folder = params.get("folder");
      setActiveFolderId(parseResourceFolder(folder));
      setViewerResource(item ?? null);
      setViewerPage(item ? Number(params.get("page")) || getReadingProgress(item.id) : null);
    }
    window.addEventListener("popstate", restoreReader);
    return () => window.removeEventListener("popstate", restoreReader);
  }, [resourceById]);

  const closeViewer = useCallback(() => {
    if (window.history.state?.utilityReader) {
      window.history.back();
      return;
    }
    setViewerResource(null);
    setViewerPage(null);
  }, []);

  const handleFolderChange = useCallback((folderId: string | null) => {
    suppressFolderScrollRef.current = true;
    setActiveFolderId(folderId);
  }, []);

  useEffect(() => {
    if (!scrollToFolderId) return;
    const timer = window.setTimeout(() => setScrollToFolderId(null), 900);
    return () => window.clearTimeout(timer);
  }, [scrollToFolderId]);

  const handleVaultSearch = useCallback(
    (value: string) => {
      setSearchQuery(value);
      if (value.trim().length >= 3) {
        setAiSearchQuery(value.trim());
      } else {
        setAiSearchQuery("");
      }
    },
    [setSearchQuery, setAiSearchQuery],
  );

  const aiSearchActive = aiSearchQuery.trim().length >= 3;
  const visibleContentResults = aiSearchActive ? contentResults : [];
  const visibleSearchingContent = aiSearchActive && isSearchingContent;

  useEffect(() => {
    if (!aiSearchActive) return;

    const abortController = new AbortController();
    const requestId = ++searchRequestIdRef.current;
    const timer = setTimeout(async () => {
      try {
        setIsSearchingContent(true);
        setContentResults([]);
        const { utilityFetch } = await import("@/lib/utilityServer");
        const query = new URLSearchParams({
          q: aiSearchQuery.slice(0, 120),
          year: academicYear,
          branch,
          semester: String(semester),
        });
        const response = await utilityFetch(`/public/search?${query}`, {
          public: true,
          timeoutMs: 4_000,
          signal: abortController.signal,
        });
        if (!response?.ok) return;
        const { results } = await response.json() as { results: RAGSearchResult[] };
        if (searchRequestIdRef.current === requestId) {
          setContentResults(results);
        }
      } catch (err: unknown) {
        const name = err instanceof Error ? err.name : "";
        if (name !== "AbortError") {
          console.error("Content search error:", err);
        }
      } finally {
        if (searchRequestIdRef.current === requestId) {
          setIsSearchingContent(false);
        }
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      abortController.abort();
    };
  }, [aiSearchActive, aiSearchQuery, academicYear, branch, semester]);

  const searchedResources = useMemo(() => {
    const all = selectedSubject ? (subjectsMap[selectedSubject] ?? []) : [];
    if (!deferredSearch.trim()) return all;
    const q = deferredSearch.toLowerCase();
    return all.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.subject_name.toLowerCase().includes(q) ||
        isSubjectMatch(r.subject_name, deferredSearch),
    );
  }, [selectedSubject, subjectsMap, deferredSearch]);

  const filteredResources = useMemo(() => {
    if (effectiveSelectedFilter === "all") return searchedResources;
    if (effectiveSelectedFilter === "question-bank") {
      return searchedResources.filter(
        (r) =>
          r.category === "question-bank" ||
          r.category === "solved-question-bank",
      );
    }
    if (
      effectiveSelectedFilter === "writeup" ||
      effectiveSelectedFilter === "codes"
    ) {
      return searchedResources.filter(
        (r) => isAssignmentCategory(r.category) || isDatasetResource(r),
      );
    }
    return searchedResources.filter(
      (r) => r.category === effectiveSelectedFilter,
    );
  }, [searchedResources, effectiveSelectedFilter]);

  // Single-pass filter counts across searchedResources.
  const filterCounts = useMemo(() => {
    const counts: Record<ResourceFilter, number> = {
      all: searchedResources.length,
      notes: 0,
      "question-bank": 0,
      "solved-question-bank": 0,
      ppt: 0,
      pyq: 0,
      writeup: 0,
      codes: 0,
      other: 0,
      social: 0,
    };
    for (const r of searchedResources) {
      if (
        r.category === "question-bank" ||
        r.category === "solved-question-bank"
      ) {
        counts["question-bank"] += 1;
      } else if (isAssignmentCategory(r.category) || isDatasetResource(r)) {
        counts.writeup += 1;
      } else if (r.category in counts) {
        counts[r.category as ResourceFilter] += 1;
      }
    }
    return counts;
  }, [searchedResources]);

  const showAssignments =
    effectiveSelectedFilter === "all" ||
    effectiveSelectedFilter === "writeup" ||
    effectiveSelectedFilter === "codes";
  const showNotes =
    effectiveSelectedFilter === "all" || effectiveSelectedFilter === "notes";
  const showPpt =
    effectiveSelectedFilter === "all" || effectiveSelectedFilter === "ppt";
  const showPyq =
    effectiveSelectedFilter === "all" || effectiveSelectedFilter === "pyq";
  const showQb =
    effectiveSelectedFilter === "all" ||
    effectiveSelectedFilter === "question-bank";
  const showOther =
    effectiveSelectedFilter === "all" || effectiveSelectedFilter === "other";

  const assignmentFolders = useMemo(
    () =>
      showAssignments
        ? groupByAssignment(
            filteredResources.filter(
              (r) => isAssignmentCategory(r.category) || isDatasetResource(r),
            ),
            selectedSubject ?? undefined,
          )
        : [],
    [showAssignments, filteredResources, selectedSubject],
  );

  const notesFolders = useMemo(
    () =>
      showNotes
        ? groupByUnit(
            filteredResources.filter((r) => r.category === "notes"),
            selectedSubject ?? undefined,
          )
        : [],
    [showNotes, filteredResources, selectedSubject],
  );

  const pptFolders = useMemo(
    () =>
      showPpt
        ? groupByUnit(
            filteredResources.filter((r) => r.category === "ppt"),
            selectedSubject ?? undefined,
          )
        : [],
    [showPpt, filteredResources, selectedSubject],
  );

  const pyqGrouped = useMemo(
    () =>
      showPyq
        ? groupByYear(
            filteredResources.filter((r) => r.category === "pyq"),
            selectedSubject ?? undefined,
          )
        : { folders: [], loose: [] },
    [showPyq, filteredResources, selectedSubject],
  );

  const qbItems = useMemo(
    () =>
      showQb
        ? filteredResources.filter(
            (r) =>
              r.category === "question-bank" ||
              r.category === "solved-question-bank",
          )
        : [],
    [showQb, filteredResources],
  );

  const otherItems = useMemo(
    () =>
      showOther
        ? filteredResources.filter(
            (r) => r.category === "other" && !isDatasetResource(r),
          )
        : [],
    [showOther, filteredResources],
  );

  const summaryHint = useMemo(() => {
    const summary = subjectSummaryCounts(searchedResources);
    const parts: string[] = [];
    if (summary.assignments > 0) {
      parts.push(
        `${summary.assignments} assignment${summary.assignments === 1 ? "" : "s"}`,
      );
    }
    if (summary.notes > 0) {
      parts.push(`${summary.notes} note${summary.notes === 1 ? "" : "s"}`);
    }
    if (summary.ppt > 0) {
      parts.push(`${summary.ppt} PPT${summary.ppt === 1 ? "" : "s"}`);
    }
    if (summary.pyq > 0) parts.push(`${summary.pyq} PYQ`);
    if (summary.qb > 0) parts.push(`${summary.qb} QB`);
    return parts.join(" · ");
  }, [searchedResources]);

  const viewerSiblings = useMemo(
    () =>
      viewerResource
        ? findAssignmentSiblings(viewerResource, resources)
        : [],
    [viewerResource, resources],
  );

  const handleSelectFilter = useCallback((value: ResourceFilter) => {
    setSelectedFilter(value);
    setActiveFolderId(null);
  }, []);

  const handleClearFilters = useCallback(() => {
    handleVaultSearch("");
    setSelectedFilter("all");
    setActiveFolderId(null);
  }, [handleVaultSearch]);

  const breadcrumbFolderLabel = folderLabelFromId(activeFolderId);
  const breadcrumbFilterLabel =
    filterLabel(effectiveSelectedFilter) ||
    (activeFolderId?.startsWith("assignment-")
      ? "Assignments"
      : activeFolderId?.startsWith("unit-")
        ? effectiveSelectedFilter === "ppt"
          ? "Presentations"
          : "Notes"
        : activeFolderId?.startsWith("year-")
          ? "PYQ"
          : null);

  if (catalogLoading && resources.length === 0) {
    return <PageSkeleton variant="split" />;
  }

  return (
    <PageShell className="vault-library">
      <PageHeader
        className="mb-3"
        title="Resource Vault"
        actions={
          <>
            <span className="text-sm text-muted">{resources.length} {resources.length === 1 ? "file" : "files"}</span>
            {(favoriteResources.length > 0 || recentResources.length > 0) && (
              <button className="min-h-11 px-2 text-sm font-medium text-primary" onClick={() => setSavedOpen(true)}>
                Saved &amp; recent
              </button>
            )}
          </>
        }
      />

      <Modal open={savedOpen} onClose={() => setSavedOpen(false)} title="Saved and recent files">
        <QuickAccessStrips
          favoriteResources={favoriteResources}
          recentResources={recentResources}
          resourceById={resourceById}
          onOpenResource={(item) => { setSavedOpen(false); openResource(item); }}
          onJumpSubject={(name) => { setSavedOpen(false); handleJumpSubject(name); }}
          onUnfavorite={handleUnfavorite}
        />
      </Modal>

      <VaultBreadcrumb
        academicYear={academicYear}
        branch={branch}
        semester={semester}
        selectedSubject={selectedSubject}
        breadcrumbFilterLabel={breadcrumbFilterLabel}
        breadcrumbFolderLabel={breadcrumbFolderLabel}
        onClearSubjectScope={() => {
          setSelectedFilter("all");
          setActiveFolderId(null);
        }}
        onClearFolder={() => setActiveFolderId(null)}
      />

      {catalogError ? (
        !online ? (
          <NeedsConnection
            className="mb-8"
            description="Connect to refresh the catalog. Files saved for offline use stay available on this device."
          />
        ) : (
          <ErrorState
            className="mb-8"
            title="Couldn’t load the vault catalog"
            description={`${catalogError}. This isn’t an empty semester. Please try again.`}
            onRetry={retryCatalog}
          />
        )
      ) : resources.length === 0 ? (
        <EmptyState
          icon={<Folder className="w-10 h-10 text-muted/40" />}
          title="No files found"
          description={
            academicYear === LEGACY_ACADEMIC_YEAR
              ? `You're on the archive year ${LEGACY_ACADEMIC_YEAR}. Switch Workspace Scope to the current year to see ${branch} Semester ${semester} notes.`
              : `No resources uploaded for ${branch} Semester ${semester} yet.`
          }
        />
      ) : (
        <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start">
          <SubjectSidebar
            filteredSubjectNames={filteredSubjectNames}
            subjectsMap={subjectsMap}
            selectedSubject={selectedSubject}
            onSelectSubject={selectSubject}
          />

          <div className="flex-1 w-full min-w-0 relative space-y-4">
            {isSubjectPending && (
              <div
                className="absolute inset-0 z-20 rounded-2xl bg-background/70 flex flex-col items-center justify-center gap-3 pointer-events-none"
                role="status"
                aria-live="polite"
              >
                <span className="loading-orb" aria-hidden />
                <p className="text-xs font-medium text-muted tracking-wide">
                  Switching subject…
                </p>
              </div>
            )}

            {selectedSubject && subjectsMap[selectedSubject] ? (
              <div className="flex flex-col gap-3 lg:gap-5">

                <VaultFilterHeader
                  selectedSubject={selectedSubject}
                  summaryHint={summaryHint}
                  searchQuery={searchQuery}
                  selectedFilter={effectiveSelectedFilter}
                  filteredCount={filteredResources.length}
                  filterCounts={filterCounts}
                  onSearchChange={handleVaultSearch}
                  onSelectFilter={handleSelectFilter}
                  onClearFilters={handleClearFilters}
                />

                {effectiveSelectedFilter !== "social" && (
                  <ContentMatchGrid
                    results={visibleContentResults.filter((result) => result.resource_id && resourceById.has(result.resource_id))}
                    searching={visibleSearchingContent}
                    resourceById={resourceById}
                    onOpenResource={openResource}
                  />
                )}

                {effectiveSelectedFilter === "social" ? (
                  <QASubjectTab subjectName={selectedSubject} />
                ) : filteredResources.length === 0 ? (
                  <EmptyState
                    icon={<Search className="w-6 h-6" />}
                    title="No matching files"
                    description={
                      searchQuery
                        ? `No file names match "${searchQuery}" in this subject.`
                        : "No files match the selected filter."
                    }
                  />
                ) : (
                  <div className="space-y-8 [overflow-anchor:none]">
                    {showNotes && (
                      <ResourceSection
                        title="Notes"
                        icon={<FileText className="w-3.5 h-3.5" />}
                        accentColor="var(--accent-notes)"
                        folders={notesFolders}
                        onOpenResource={openResource}
                        onSummarize={setSummarizingResource}
                        onShare={shareResource}
                        onFavorite={handleFavorite}
                        favoriteIds={favoriteIds}
                        offlineDriveIds={offlineDriveIds}
                        activeFolderId={activeFolderId}
                        scrollToFolderId={scrollToFolderId}
                        onFolderChange={handleFolderChange}
                        highlightFileId={viewerResource?.id}
                      />
                    )}

                    {showQb && qbItems.length > 0 && (
                      <ResourceSection
                        title="Question Banks"
                        icon={<BookOpenCheck className="w-3.5 h-3.5" />}
                        accentColor="var(--accent-qb)"
                        items={qbItems.filter(
                          (r) => r.category === "question-bank",
                        )}
                        onOpenResource={openResource}
                        onShare={shareResource}
                        onFavorite={handleFavorite}
                        favoriteIds={favoriteIds}
                        offlineDriveIds={offlineDriveIds}
                      />
                    )}

                    {showQb &&
                      qbItems.some(
                        (r) => r.category === "solved-question-bank",
                      ) && (
                        <ResourceSection
                          title="Solved Question Banks"
                          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          accentColor="var(--accent-qb-solved)"
                          items={qbItems.filter(
                            (r) => r.category === "solved-question-bank",
                          )}
                          onOpenResource={openResource}
                          onShare={shareResource}
                          onFavorite={handleFavorite}
                          favoriteIds={favoriteIds}
                        offlineDriveIds={offlineDriveIds}
                        />
                      )}

                    {showPpt && (
                      <ResourceSection
                        title="Presentations"
                        icon={<FileSpreadsheet className="w-3.5 h-3.5" />}
                        accentColor="var(--accent-ppt)"
                        folders={pptFolders}
                        onOpenResource={openResource}
                        onSummarize={setSummarizingResource}
                        onShare={shareResource}
                        onFavorite={handleFavorite}
                        favoriteIds={favoriteIds}
                        offlineDriveIds={offlineDriveIds}
                        activeFolderId={activeFolderId}
                        scrollToFolderId={scrollToFolderId}
                        onFolderChange={handleFolderChange}
                        highlightFileId={viewerResource?.id}
                      />
                    )}

                    {showPyq && (
                      <ResourceSection
                        title="Previous Year Questions"
                        icon={<FileText className="w-3.5 h-3.5" />}
                        accentColor="var(--accent-pyq)"
                        folders={pyqGrouped.folders}
                        fileRows={pyqGrouped.loose}
                        onOpenResource={openResource}
                        onSummarize={setSummarizingResource}
                        onShare={shareResource}
                        onFavorite={handleFavorite}
                        favoriteIds={favoriteIds}
                        offlineDriveIds={offlineDriveIds}
                        activeFolderId={activeFolderId}
                        scrollToFolderId={scrollToFolderId}
                        onFolderChange={handleFolderChange}
                        highlightFileId={viewerResource?.id}
                      />
                    )}

                    {showAssignments && assignmentFolders.length > 0 && (
                      <ResourceSection
                        title="Assignments"
                        icon={<ClipboardList className="w-3.5 h-3.5" />}
                        accentColor="var(--accent-codes)"
                        folders={assignmentFolders}
                        onOpenResource={openResource}
                        onSummarize={setSummarizingResource}
                        onShare={shareResource}
                        onFavorite={handleFavorite}
                        favoriteIds={favoriteIds}
                        offlineDriveIds={offlineDriveIds}
                        activeFolderId={activeFolderId}
                        scrollToFolderId={scrollToFolderId}
                        onFolderChange={handleFolderChange}
                        highlightFileId={viewerResource?.id}
                      />
                    )}

                    {showOther && otherItems.length > 0 && (
                      <ResourceSection
                        title="Other Resources"
                        icon={<HardDrive className="w-3.5 h-3.5" />}
                        accentColor="var(--accent-other)"
                        items={otherItems}
                        onOpenResource={openResource}
                        onShare={shareResource}
                        onFavorite={handleFavorite}
                        favoriteIds={favoriteIds}
                        offlineDriveIds={offlineDriveIds}
                      />
                    )}
                  </div>
                )}
              </div>
            ) : (
              <EmptyState
                className="py-20"
                icon={<Folder className="w-8 h-8" />}
                title="Select a subject"
                description="Choose a subject from the sidebar to view its resources."
              />
            )}
          </div>
        </div>
      )}

      <AnimatePresence>
        {viewerResource && (
          <ResourceViewer
            key={viewerResource.id}
            resource={viewerResource}
            onClose={closeViewer}
            assignmentSiblings={viewerSiblings}
            files={resources.filter((item) => item.subject_name === viewerResource.subject_name)}
            onOpenRelated={openResource}
            initialPage={viewerPage}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {summarizingResource && (
          <SummaryModal
            key={summarizingResource.id}
            resourceId={summarizingResource.id}
            resourceTitle={cleanResourceTitle(summarizingResource.title)}
            onClose={() => setSummarizingResource(null)}
          />
        )}
      </AnimatePresence>
      <details className="mt-6 mb-4 rounded-lg border border-border px-3 text-sm text-muted">
        <summary className="min-h-11 cursor-pointer content-center font-medium">Study material is for reference</summary>
        <NotesDisclaimer compact className="pb-3" />
      </details>
    </PageShell>
  );
}
