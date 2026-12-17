"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AnimatePresence, m as motion } from "framer-motion";
import {
  BookOpen,
  BookUser,
  Brain,
  Building2,
  Calculator,
  CalendarCheck,
  ClipboardCopy,
  Coffee,
  FileText,
  FlaskConical,
  Folder,
  HelpCircle,
  Layers,
  MapPin,
  Search,
  Sparkles,
  StickyNote,
  Terminal,
  Timer,
  Users,
  Waypoints,
  X,
  Video,
} from "lucide-react";
import { useAcademicStore } from "@/store/academicStore";
import { loadWorkspaceResources } from "@/lib/useWorkspaceResources";
import { startNavigationProgress } from "@/components/NavigationProgress";
import { subjectToSlug } from "@/lib/resourceUrl";
import { fetchAdminStatus } from "@/lib/adminStatus";
import { workspaceQuery } from "@/lib/workspace";
import { parseCommandPrefix } from "@/lib/commandPrefixes";
import type { CampusLookup } from "@/lib/campusLookup";
import { notify } from "@/lib/toast";
import { useIsMac } from "@/lib/clientHooks";
import { Kbd } from "@/components/ui/Kbd";
import { IconButton } from "@/components/ui/IconButton";
import { useMotionSafe } from "@/lib/motion";
import {
  campusHitsFor,
  readSrsDecks,
  SUBJECT_CACHE_TTL_MS,
  subjectCache,
  type CommandItem,
} from "@/lib/commandPalette/searchIndex";
import {
  CommandClipboardPanel,
  type ClipboardPreviewState,
} from "@/components/shell/CommandClipboardPanel";
import { CommandPaletteRow } from "@/components/shell/CommandPaletteRow";

const CommandGpaPanel = dynamic(
  () =>
    import("@/components/shell/CommandGpaPanel").then((mod) => ({
      default: mod.CommandGpaPanel,
    })),
  { ssr: false },
);

type SearchSyllabusFn = (
  b: string,
  s: number,
  q: string,
) => Array<{ subject: string; title: string }>;

export default function CommandPalette() {
  const router = useRouter();
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);
  const isCommandPaletteOpen = useAcademicStore((s) => s.isCommandPaletteOpen);
  const setCommandPaletteOpen = useAcademicStore(
    (s) => s.setCommandPaletteOpen,
  );
  const motionSafe = useMotionSafe();
  const isMac = useIsMac();

  const navigate = useCallback(
    (href: string) => {
      startNavigationProgress();
      router.push(href);
    },
    [router],
  );

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [catalog, setCatalog] = useState<
    Array<{ id: string; title: string; subject_name?: string }>
  >([]);
  const [campus, setCampus] = useState<CampusLookup | null>(null);
  const [searchSyllabus, setSearchSyllabus] = useState<SearchSyllabusFn | null>(
    null,
  );
  const [srsDecks, setSrsDecks] = useState<Array<{ id: string; name: string }>>(
    [],
  );
  const [clip, setClip] = useState<ClipboardPreviewState | null>(null);
  const [gpaOpen, setGpaOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [dynamicSubjects, setDynamicSubjects] = useState<
    Array<{ id: string; name: string }>
  >([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<"key" | "mouse">("key");
  const syllabusLoadedRef = useRef(false);

  const handleQueryChange = useCallback((next: string) => {
    setQuery(next);
    setSelectedIndex(0);
    interactionRef.current = "key";
  }, []);

  const handlePointerMode = useCallback(() => {
    interactionRef.current = "mouse";
  }, []);

  const handleRowHoverIndex = useCallback((idx: number) => {
    if (interactionRef.current === "mouse") {
      setSelectedIndex(idx);
    }
  }, []);

  // Reset transient state & snapshot SRS decks cleanly on open.
  useEffect(() => {
    if (!isCommandPaletteOpen) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = requestAnimationFrame(() => {
      setQuery("");
      setSelectedIndex(0);
      interactionRef.current = "key";
      setClip(null);
      setGpaOpen(false);
      setSrsDecks(readSrsDecks());
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(raf);
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [isCommandPaletteOpen]);

  useEffect(() => {
    if (!isCommandPaletteOpen) return;
    let cancelled = false;
    void (async () => {
      try {
        const { auth } = await import("@/lib/firebase/auth");
        const user = auth.currentUser;
        if (!user) {
          if (!cancelled) setIsAdmin(false);
          return;
        }
        const { isAdmin: admin } = await fetchAdminStatus(
          () => user.getIdToken(),
          user.uid,
        );
        if (!cancelled) setIsAdmin(admin);
      } catch {
        if (!cancelled) setIsAdmin(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isCommandPaletteOpen]);

  // Load workspace subjects, catalog, campus lookup & syllabus search when open.
  useEffect(() => {
    if (!isCommandPaletteOpen) return;

    let cancelled = false;
    const cacheKey = `${academicYear}:${branch}:${semester}`;
    const cached = subjectCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < SUBJECT_CACHE_TTL_MS) {
      queueMicrotask(() => {
        if (!cancelled) setDynamicSubjects(cached.subjects);
      });
    } else {
      queueMicrotask(() => {
        if (!cancelled) setDynamicSubjects([]);
      });
    }

    loadWorkspaceResources(academicYear, branch, semester)
      .then((entry) => {
        if (cancelled) return;
        const filtered = entry.subjects
          .filter((name) => name.toUpperCase() !== "SYLLABUS")
          .map((name) => ({ id: subjectToSlug(name), name }));
        subjectCache.set(cacheKey, { fetchedAt: Date.now(), subjects: filtered });
        setDynamicSubjects(filtered);
        setCatalog(
          entry.resources.map((resource) => ({
            id: resource.id,
            title: resource.title,
            subject_name: resource.subject_name,
          })),
        );
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Error fetching subjects in CommandPalette:", error);
        }
      });

    if (!campus) {
      void import("@/lib/campusLookup")
        .then(({ loadCampusLookup }) => loadCampusLookup())
        .then((lookup) => {
          if (!cancelled) setCampus(lookup);
        });
    }

    if (!syllabusLoadedRef.current) {
      syllabusLoadedRef.current = true;
      void import("@/lib/syllabusData").then((mod) => {
        if (!cancelled) setSearchSyllabus(() => mod.searchSyllabusTopics);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [academicYear, branch, semester, isCommandPaletteOpen, campus]);

  const items = useMemo<CommandItem[]>(() => {
    const qs = workspaceQuery(academicYear, branch, semester);
    const baseItems: CommandItem[] = [
      {
        id: "help-shortcuts",
        title: "Keyboard shortcuts help",
        category: "Quick Actions",
        icon: HelpCircle,
        badge: "?",
        hint: "Alt+T timer · Alt+B break · Alt+A ask · Alt+G GPA · Alt+R SRS · Alt+S syllabus · Alt+C community · Viewer: Ctrl+F find, Esc close, F fullscreen, D download, O open",
        action: () => {
          notify.message("Shortcuts", {
            description:
              "Alt+T timer · Alt+B break · Alt+A ask · Alt+G GPA · Alt+R SRS · Alt+S syllabus · Alt+C community. Viewer: Ctrl/⌘+F find, Esc close, F fullscreen, D download, O open tab.",
            duration: 8000,
          });
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "timer-start",
        title: "Start 25m Pomodoro Timer",
        category: "Quick Actions",
        icon: Timer,
        shortcut: "T",
        badge: "Focus",
        action: () => {
          navigate(`/timer?mode=work&start=true&${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "break-start",
        title: "Take 5m Short Break",
        category: "Quick Actions",
        icon: Coffee,
        shortcut: "B",
        badge: "Rest",
        action: () => {
          navigate(`/timer?mode=break&start=true&${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "ask-ai-quick",
        title: "Ask AI Study Assistant",
        category: "Quick Actions",
        icon: Brain,
        shortcut: "A",
        badge: "AI RAG",
        action: () => {
          navigate(`/ask?${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "gpa-calc-quick",
        title: `Calculate Sem ${semester} GPA Strategy`,
        category: "Quick Actions",
        icon: Calculator,
        shortcut: "G",
        badge: "Simulator",
        action: () => {
          navigate(`/gpa?${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "srs-review-quick",
        title: "Review Due Flashcards (SRS)",
        category: "Quick Actions",
        icon: Layers,
        shortcut: "R",
        badge: "Active Recall",
        action: () => {
          navigate(`/srs?${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-srs",
        title: "Open SRS Flashcards Deck Reviewer",
        category: "Navigation",
        icon: Layers,
        badge: "Recall",
        action: () => {
          navigate(`/srs?${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-community",
        title: "Explore Community Shared Decks",
        category: "Navigation",
        icon: Users,
        shortcut: "C",
        badge: "Social",
        action: () => {
          navigate(`/community?${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-campus",
        title: "Campus Hub: Seating, Directory, Labs",
        category: "Navigation",
        icon: Building2,
        badge: "Campus",
        action: () => {
          navigate("/campus");
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-campus-seating",
        title: "Faculty Seating Chart",
        category: "Navigation",
        icon: MapPin,
        action: () => {
          navigate("/campus/seating");
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-campus-directory",
        title: "Faculty Directory",
        category: "Navigation",
        icon: BookUser,
        action: () => {
          navigate("/campus/directory");
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-campus-labs",
        title: "Campus Lab Registry",
        category: "Navigation",
        icon: FlaskConical,
        action: () => {
          navigate("/campus/labs");
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-videos",
        title: "Open Videos",
        category: "Navigation",
        icon: Video,
        action: () => {
          navigate(`/videos?${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-syllabus",
        title: "View Syllabus & Curriculum",
        category: "Navigation",
        icon: BookOpen,
        shortcut: "S",
        badge: "Curriculum",
        action: () => {
          navigate(`/syllabus?${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-resources",
        title: "Browse Resource Vault (Notes, PYQs)",
        category: "Navigation",
        icon: FileText,
        action: () => {
          navigate(`/resources?${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-notes",
        title: "Open private notes",
        category: "Navigation",
        icon: StickyNote,
        action: () => {
          navigate("/notes");
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-planner",
        title: "Open Weekly Study Planner",
        category: "Navigation",
        icon: CalendarCheck,
        action: () => {
          navigate(`/planner?${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-clipboard",
        title: "Open Online Clipboard",
        category: "Navigation",
        icon: ClipboardCopy,
        badge: "Sync",
        action: () => {
          navigate("/clipboard");
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-qa",
        title: "Open Doubt Board",
        category: "Navigation",
        icon: HelpCircle,
        badge: "Q&A",
        action: () => {
          navigate(`/qa?${qs}`);
          setCommandPaletteOpen(false);
        },
      },
      {
        id: "nav-visualize",
        title: "Open Algorithm Visualizers",
        category: "Navigation",
        icon: Waypoints,
        badge: "AI",
        action: () => {
          navigate("/visualize");
          setCommandPaletteOpen(false);
        },
      },
      ...(isAdmin
        ? [
            {
              id: "nav-admin",
              title: "Admin Storage Sync Dashboard",
              category: "Navigation" as const,
              icon: Terminal,
              badge: "Admin",
              action: () => {
                navigate("/admin");
                setCommandPaletteOpen(false);
              },
            },
          ]
        : []),
    ];

    const subjectItems: CommandItem[] = dynamicSubjects.map((sub) => ({
      id: `subj-${sub.id}`,
      title: sub.name,
      category: "Subjects",
      icon: Folder,
      badge: `${branch} Sem ${semester}`,
      hint: "Open vault · notes, assignments",
      action: () => {
        const params = new URLSearchParams({
          year: academicYear,
          branch,
          semester: String(semester),
          subject: subjectToSlug(sub.name),
        });
        navigate(`/resources?${params.toString()}`);
        setCommandPaletteOpen(false);
      },
    }));

    return [...baseItems, ...subjectItems];
  }, [
    navigate,
    setCommandPaletteOpen,
    dynamicSubjects,
    branch,
    semester,
    academicYear,
    isAdmin,
  ]);

  const filteredItems = useMemo(() => {
    const trimmed = deferredQuery.trim();
    if (trimmed.startsWith(">")) {
      const qs = workspaceQuery(academicYear, branch, semester);
      return parseCommandPrefix(trimmed).map((command) => ({
        id: command.id,
        title: command.title,
        category: "Quick Actions" as const,
        icon:
          command.kind === "timer"
            ? Timer
            : command.kind === "clip"
              ? ClipboardCopy
              : command.kind === "gpa"
                ? Calculator
                : command.kind === "todo"
                  ? CalendarCheck
                  : Brain,
        hint: command.hint,
        action: () => {
          if (command.kind === "timer") {
            const minutes = Number(command.payload) || 25;
            void import("@/lib/focusTimer").then(({ startFocusMinutes }) => {
              startFocusMinutes(minutes, "Focus");
              notify.success(`${minutes}m focus started`);
            });
            setCommandPaletteOpen(false);
            return;
          }
          if (command.kind === "clip") {
            const code = command.payload
              .toLowerCase()
              .replace(/[^abcdefghjkmnpqrstuvwxyz23456789]/g, "");
            if (code.length < 6) {
              notify.error("Enter the share code");
              return;
            }
            setGpaOpen(false);
            setClip({ code, status: "loading", text: "" });
            void import("@/lib/utilityServer")
              .then(({ fetchPublicClipboard }) => fetchPublicClipboard(code))
              .then(async (res) => {
                if (!res.ok) {
                  setClip({
                    code,
                    status: "error",
                    text: "That code is missing or expired.",
                  });
                  return;
                }
                const data = (await res.json()) as { text?: string };
                setClip({ code, status: "ready", text: data.text || "" });
              })
              .catch(() => {
                setClip({
                  code,
                  status: "error",
                  text: "Could not load that code.",
                });
              });
            return;
          }
          if (command.kind === "todo") {
            if (!command.payload) return;
            void Promise.all([
              import("@/lib/taskDate"),
              import("@/lib/appendPlannerTask"),
            ]).then(([{ parseTaskWhen }, { appendTodayTask }]) => {
              const when = parseTaskWhen(command.payload);
              void appendTodayTask(when.text, when.date);
              notify.success(`Added for ${when.label}`);
            });
            setCommandPaletteOpen(false);
            return;
          }
          if (command.kind === "gpa") {
            if (command.payload) {
              const next = Number(command.payload);
              if (Number.isFinite(next)) {
                void import("@/components/shell/CommandGpaPanel").then(
                  ({ writeGpaTarget }) => writeGpaTarget(next),
                );
              }
            }
            setClip(null);
            setGpaOpen(true);
            return;
          }
          const ask = command.payload || trimmed.replace(/^>\s*ask\s*/i, "");
          navigate(`/ask?tab=chat&prompt=${encodeURIComponent(ask)}&${qs}`);
          setCommandPaletteOpen(false);
        },
      }));
    }

    const q = trimmed.toLowerCase();
    const base = !q
      ? items
      : items.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            item.badge?.toLowerCase().includes(q),
        );
    if (q.length < 2) return base;

    const qs = workspaceQuery(academicYear, branch, semester);
    const fileHits = catalog
      .filter((file) =>
        `${file.title} ${file.subject_name || ""}`.toLowerCase().includes(q),
      )
      .slice(0, 5)
      .map((file) => ({
        id: `file-${file.id}`,
        title: file.title,
        category: "Search" as const,
        icon: FileText,
        badge: file.subject_name,
        action: () => {
          const params = new URLSearchParams(qs);
          params.set("view", file.id);
          navigate(`/resources?${params.toString()}`);
          setCommandPaletteOpen(false);
        },
      }));
    const topicHits = (
      searchSyllabus ? searchSyllabus(branch, semester, q) : []
    ).map((topic) => ({
      id: `topic-${topic.subject}-${topic.title}`,
      title: topic.title,
      category: "Search" as const,
      icon: BookOpen,
      badge: topic.subject,
      action: () => {
        navigate(`/syllabus?${qs}`);
        setCommandPaletteOpen(false);
      },
    }));
    const deckHits = srsDecks
      .filter((deck) => deck.name.toLowerCase().includes(q))
      .slice(0, 4)
      .map((deck) => ({
        id: `deck-${deck.id}`,
        title: deck.name,
        category: "Search" as const,
        icon: Layers,
        badge: "SRS",
        action: () => {
          navigate(`/srs?${qs}`);
          setCommandPaletteOpen(false);
        },
      }));
    const campusHits = campusHitsFor(campus, q).map((hit) => ({
      id: hit.id,
      title: hit.title,
      category: "Search" as const,
      icon: Building2,
      badge: hit.badge,
      hint: hit.hint,
      action: () => {
        notify.message(hit.title, { description: hit.hint });
        setCommandPaletteOpen(false);
      },
    }));
    return [...fileHits, ...topicHits, ...deckHits, ...campusHits, ...base];
  }, [
    items,
    deferredQuery,
    catalog,
    campus,
    srsDecks,
    academicYear,
    branch,
    semester,
    navigate,
    setCommandPaletteOpen,
    searchSyllabus,
  ]);

  const groupedItems = useMemo(() => {
    return filteredItems.reduce(
      (acc, item) => {
        if (!acc[item.category]) acc[item.category] = [];
        acc[item.category].push(item);
        return acc;
      },
      {} as Record<string, CommandItem[]>,
    );
  }, [filteredItems]);

  const indexById = useMemo(
    () => new Map(filteredItems.map((it, idx) => [it.id, idx])),
    [filteredItems],
  );

  useEffect(() => {
    if (!isCommandPaletteOpen) return;

    const handleModalKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setCommandPaletteOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (filteredItems.length === 0) return;
        interactionRef.current = "key";
        setSelectedIndex((prev) => (prev + 1) % filteredItems.length);
        inputRef.current?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (filteredItems.length === 0) return;
        interactionRef.current = "key";
        setSelectedIndex(
          (prev) => (prev - 1 + filteredItems.length) % filteredItems.length,
        );
        inputRef.current?.focus();
      } else if (e.key === "Enter" && e.shiftKey && query.trim()) {
        e.preventDefault();
        const qs = workspaceQuery(academicYear, branch, semester);
        navigate(
          `/ask?tab=chat&prompt=${encodeURIComponent(query.trim())}&${qs}`,
        );
        setCommandPaletteOpen(false);
      } else if (e.key === "Enter" && e.target === inputRef.current) {
        e.preventDefault();
        if (filteredItems[selectedIndex]) {
          filteredItems[selectedIndex].action();
        }
      } else if (e.key === "Tab") {
        const root = dialogRef.current;
        if (!root) return;
        const focusable = root.querySelectorAll<HTMLElement>(
          'input, button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        e.preventDefault();
        const list = Array.from(focusable).filter((element) => element.tabIndex >= 0 && element.offsetParent !== null);
        if (!list.length) return;
        const idx = list.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey
          ? idx <= 0
            ? list.length - 1
            : idx - 1
          : idx >= list.length - 1
            ? 0
            : idx + 1;
        list[next]?.focus();
      }
    };

    window.addEventListener("keydown", handleModalKeyDown);
    return () => window.removeEventListener("keydown", handleModalKeyDown);
  }, [
    isCommandPaletteOpen,
    filteredItems,
    selectedIndex,
    setCommandPaletteOpen,
    query,
    academicYear,
    branch,
    semester,
    navigate,
  ]);

  useEffect(() => {
    if (interactionRef.current === "mouse" || !listRef.current || filteredItems.length === 0) return;
    const activeElem = listRef.current.querySelector(
      `[data-index="${selectedIndex}"]`,
    );
    if (activeElem) {
      activeElem.scrollIntoView({ block: "nearest", behavior: "auto" });
    }
  }, [selectedIndex, filteredItems]);

  return (
    <AnimatePresence>
      {isCommandPaletteOpen && (
        <div className="phone-command-layer fixed inset-0 z-launcher flex items-start justify-center pt-16 sm:pt-24 px-4 pb-4">
          <motion.div
            {...motionSafe.fade}
            transition={{ duration: motionSafe.duration }}
            onClick={() => setCommandPaletteOpen(false)}
            className="fixed inset-0 bg-background/55 backdrop-blur-md"
          />

          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            {...motionSafe.pop}
            transition={{ duration: motionSafe.duration, ease: motionSafe.ease }}
            className="relative w-full max-w-2xl max-h-full min-h-0 os-window shadow-window flex flex-col z-10"
          >
            <div
              data-glass-cursor-native=""
              className="relative flex min-h-14 shrink-0 items-center px-4 py-2.5 gap-2 border-b border-border bg-card/40"
            >
              <Search className="w-5 h-5 text-muted shrink-0 mr-1" />
              <input
                ref={inputRef}
                type="text"
                aria-label="Search files, subjects and tools"
                placeholder="Search files, subjects and tools"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                className="flex-1 min-w-0 bg-transparent border-none outline-none focus-seamless text-base font-medium text-foreground placeholder:text-muted/50 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
              />
              {query && (
                <IconButton
                  size="sm"
                  label="Clear search"
                  onClick={() => handleQueryChange("")}
                >
                  <X className="w-4 h-4" />
                </IconButton>
              )}
              <Kbd className="hidden sm:inline-flex shrink-0">Esc</Kbd>
            </div>

            {clip && <CommandClipboardPanel clip={clip} />}
            {gpaOpen && <CommandGpaPanel />}

            <div
              ref={listRef}
              className="min-h-0 max-h-[60dvh] overflow-y-auto overscroll-contain p-2.5 space-y-4 custom-scrollbar"
            >
              {filteredItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Sparkles className="w-8 h-8 text-muted/30 mb-3" />
                  <p className="text-sm font-medium text-foreground mb-1">
                    No results found
                  </p>
                  <p className="text-xs text-muted">
                    Try searching for &apos;timer&apos;, &apos;DBMS&apos;, or
                    &apos;planner&apos;
                  </p>
                </div>
              ) : (
                Object.entries(groupedItems).map(([category, catItems]) => (
                  <div key={category} className="space-y-1.5">
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted flex items-center gap-2 select-none">
                      <span>{category}</span>
                      <div className="h-px flex-1 bg-border/50" />
                    </div>
                    {catItems.map((item) => (
                      <CommandPaletteRow
                        key={item.id}
                        item={item}
                        globalIdx={indexById.get(item.id) ?? -1}
                        isSelected={(indexById.get(item.id) ?? -1) === selectedIndex}
                        query={deferredQuery}
                        onSelectIndex={handleRowHoverIndex}
                        onPointerMode={handlePointerMode}
                      />
                    ))}
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:flex px-4 py-3 border-t border-border bg-surface/30 items-center justify-between text-xs font-medium text-muted select-none">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 bg-surface border border-border rounded shadow-sm font-bold text-foreground">
                    ↑
                  </kbd>
                  <kbd className="px-1.5 py-0.5 bg-surface border border-border rounded shadow-sm font-bold text-foreground">
                    ↓
                  </kbd>
                  to navigate
                </span>
                <span className="flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 bg-surface border border-border rounded shadow-sm font-bold text-foreground">
                    ↵
                  </kbd>
                  to select
                </span>
              </div>
              <span className="flex items-center gap-1 text-muted">
                <span>Academic Spotlight OS</span>
                <span className="px-1.5 py-0.5 bg-surface border border-border rounded text-[9px] font-bold uppercase tracking-wider">
                  {isMac ? "macOS" : "Windows"}
                </span>
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
