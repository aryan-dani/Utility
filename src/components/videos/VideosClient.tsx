"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Bookmark, Flag, Search, ThumbsUp, Video } from "lucide-react";
import { useAcademicStore } from "@/store/academicStore";
import { useWorkspaceResources } from "@/lib/useWorkspaceResources";
import { useNavUserSession } from "@/lib/firebase/useNavUserSession";
import { useAdminStatus } from "@/lib/adminStatus";
import { videosFetch } from "@/lib/videosApi";
import { readLastList, saveLastList } from "@/lib/videoLastList";
import { arrivedByHistory, recallList, rememberList, rememberView, type VideoView } from "@/lib/videoListCache";
import { isImeKey } from "@/lib/videosIme";
import { nocookieEmbedUrl, parseYouTubeId, youtubeWatchUrl } from "@/lib/youtubeId";
import { notify } from "@/lib/toast";
import { VideoDialog } from "@/components/videos/VideoDialog";
import { VideoThumb } from "@/components/videos/VideoThumb";
import { VideoWindow } from "@/components/videos/VideoWindow";
import { VIDEO_BROWSE_PAGE, VIDEO_LEGACY_PAGE, VIDEO_SEARCH_PAGE, catalogNextCursor } from "@/lib/videoWindow";
import { VideoSelect, type VideoOption } from "@/components/videos/VideoSelect";
import {
  Button,
  ButtonLink,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  PageShell,
  Textarea,
} from "@/components/ui";

const KINDS = [
  { value: "concept", label: "Concept" },
  { value: "numericals", label: "Numericals" },
  { value: "revision", label: "Revision" },
  { value: "full-lecture", label: "Full lecture" },
  { value: "crash-course", label: "Crash course" },
] as const;

/** After this long, a returning visitor sees their last list while the request continues. */
const SLOW_LIST_MS = 4000;

const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi" },
  { value: "mr", label: "Marathi" },
];

type VideoRow = {
  id: string;
  youtube_id: string;
  title: string;
  channel: string;
  thumbnail_url: string;
  subject: string;
  topic_unit: string | null;
  unit: string | null;
  topic: string | null;
  kind: string;
  language: string;
  upvotes: number;
  status: string;
  user_vote?: 1 | null;
  is_saved?: boolean;
};

type RequestRow = {
  id: string;
  topic: string;
  subject: string | null;
  note: string | null;
  youtube_url: string | null;
  status: string;
};

function withCurrent(options: VideoOption[], current: string): VideoOption[] {
  if (!current || options.some((option) => option.value === current)) return options;
  return [...options, { value: current, label: current }];
}

function kindLabel(value: string): string {
  return KINDS.find((item) => item.value === value)?.label ?? value;
}

function writeParam(key: string, value: string) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
}

export default function VideosClient() {
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);
  const { subjects } = useWorkspaceResources();
  const { user } = useNavUserSession();
  const { isAdmin, email } = useAdminStatus();
  const canPublish =
    isAdmin && email?.trim().toLowerCase() === "daniaryan212@gmail.com";
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [draftQ, setDraftQ] = useState(() => searchParams.get("q") ?? "");
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [composing, setComposing] = useState(false);
  const [subject, setSubject] = useState(() => searchParams.get("subject") ?? "");
  const [unit, setUnit] = useState(() => searchParams.get("unit") ?? "");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [kind, setKind] = useState(() => searchParams.get("kind") ?? "");
  const [language, setLanguage] = useState(() => searchParams.get("language") ?? "");
  const [openId, setOpenId] = useState<string | null>(() => searchParams.get("v"));
  const listQuery = useCallback(
    (cursor?: string | null, limit?: number) => {
      const params = new URLSearchParams({
        academic_year: academicYear,
        branch,
        semester: String(semester),
      });
      const trimmed = query.trim();
      const searching = trimmed.length >= 2;
      if (searching) params.set("q", trimmed);
      if (subject) params.set("subject", subject);
      if (unit) params.set("unit", unit);
      if (kind) params.set("kind", kind);
      if (language.trim()) params.set("language", language.trim());
      params.set("limit", String(limit ?? (searching ? VIDEO_SEARCH_PAGE : VIDEO_BROWSE_PAGE)));
      if (!searching && cursor) params.set("cursor", cursor);
      return { path: `/v1/videos?${params.toString()}`, searching };
    },
    [academicYear, branch, semester, query, subject, unit, kind, language],
  );

  const listKey = listQuery().path;
  const uid = user?.uid ?? "";
  const [cached] = useState(() => recallList<VideoRow>(listKey, uid));
  const [restoreView] = useState(() => (cached && arrivedByHistory() ? cached.view : undefined));
  const [videos, setVideos] = useState<VideoRow[]>(() => cached?.rows ?? []);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  // The stored copy has no votes or saves, so acting on it could undo one.
  const [stale, setStale] = useState(false);
  const [hasMore, setHasMore] = useState(() => Boolean(cached?.cursor));
  const [unitOptions, setUnitOptions] = useState<string[]>(() => cached?.units ?? []);
  const videosRef = useRef(videos);
  const shownKeyRef = useRef(cached ? listKey : "");
  const shownScopeRef = useRef(cached ? `${academicYear}|${branch}|${semester}` : "");
  const shownUidRef = useRef(uid);
  const shownBrowseRef = useRef("");
  const uidRef = useRef(uid);
  useEffect(() => {
    uidRef.current = uid;
  }, [uid]);
  const nextCursorRef = useRef<string | null>(cached?.cursor ?? null);
  const pagingRef = useRef(false);
  const listGenRef = useRef(0);
  const openIdRef = useRef(openId);
  useEffect(() => {
    openIdRef.current = openId;
  }, [openId]);
  const [reload, setReload] = useState(0);
  const [requestOpen, setRequestOpen] = useState(false);
  const [postOpen, setPostOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editing, setEditing] = useState<VideoRow | null>(null);
  const [postSeed, setPostSeed] = useState<{ url: string; subject: string; requestId: string | null }>({
    url: "",
    subject: "",
    requestId: null,
  });
  const requestComposing = useRef(false);

  const loginHref = `/login?redirectTo=${encodeURIComponent(
    `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`,
  )}`;

  useEffect(() => {
    if (composing) return;
    const timer = window.setTimeout(() => {
      setQuery(draftQ);
      const url = new URL(window.location.href);
      const trimmed = draftQ.trim();
      if (trimmed) url.searchParams.set("q", trimmed);
      else url.searchParams.delete("q");
      const next = `${url.pathname}${url.search}`;
      if (next !== `${window.location.pathname}${window.location.search}`) {
        window.history.replaceState(window.history.state, "", next);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [draftQ, composing]);

  useEffect(() => {
    const sync = () => {
      const params = new URLSearchParams(window.location.search);
      const nextQ = params.get("q") ?? "";
      setDraftQ(nextQ);
      setQuery(nextQ);
      setSubject(params.get("subject") ?? "");
      setUnit(params.get("unit") ?? "");
      setKind(params.get("kind") ?? "");
      setLanguage(params.get("language") ?? "");
      setOpenId(params.get("v"));
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const applyPage = useCallback((page: VideoRow[], cursor: string | null, replace: boolean) => {
    setVideos((prev) => {
      const base = replace ? [] : prev;
      const seen = new Set(base.map((row) => row.id));
      const next = [...base, ...page.filter((row) => !seen.has(row.id))];
      videosRef.current = next;
      return next;
    });
    nextCursorRef.current = cursor;
    setHasMore(Boolean(cursor));
  }, []);

  useEffect(() => {
    const gen = ++listGenRef.current;
    const scope = `${academicYear}|${branch}|${semester}`;
    pagingRef.current = true;
    let cancelled = false;
    const key = listQuery().path;
    const browsing = query.trim().length < 2 && !subject && !unit && !kind && !language.trim();
    let slowTimer: number | undefined;
    let showingStored = false;
    const showStored = () => {
      if (!browsing || shownScopeRef.current === scope) return showingStored;
      const stored = readLastList<VideoRow>(scope);
      if (!stored) return false;
      showingStored = true;
      shownKeyRef.current = "";
      shownScopeRef.current = scope;
      applyPage(stored.rows, null, true);
      setUnitOptions(stored.units);
      setStale(true);
      setFailed(false);
      setLoading(false);
      return true;
    };
    const retry = { label: "Retry", onClick: () => setReload((n) => n + 1) };
    const timer = window.setTimeout(() => {
      // Refreshing the list already on screen keeps its length, so nothing moves under the reader.
      const sameList = shownKeyRef.current === key && videosRef.current.length > 0;
      const keep = sameList ? Math.min(videosRef.current.length, VIDEO_LEGACY_PAGE) : 0;
      const previousCursor = nextCursorRef.current;
      setRefreshing(!sameList);
      setMoreFailed(false);
      nextCursorRef.current = null;
      slowTimer = window.setTimeout(showStored, SLOW_LIST_MS);
      const load = async () => {
        let cursor: string | null = null;
        let first = true;
        let guard = 0;
        do {
          const { path, searching } = listQuery(cursor, first && keep > VIDEO_BROWSE_PAGE ? keep : undefined);
          const res = await videosFetch(path);
          if (cancelled || gen !== listGenRef.current) return;
          window.clearTimeout(slowTimer);
          if (!res?.ok) {
            if (showStored()) {
              notify.error("The home server didn't answer. Showing the last list you loaded.", {
                id: "videos-list",
                action: retry,
              });
            } else if (videosRef.current.length > 0 && shownScopeRef.current === scope) {
              // Rows from another year, branch, or semester would be wrong, so only this scope is kept.
              setFailed(false);
              if (sameList) nextCursorRef.current = previousCursor;
              notify.error(sameList ? "Couldn't refresh. Showing the last list." : "Search didn't finish. Showing the last results.", {
                id: "videos-list",
                action: retry,
              });
            } else {
              setFailed(true);
              setVideos([]);
              videosRef.current = [];
            }
            setHasMore(Boolean(nextCursorRef.current));
            setRefreshing(false);
            setLoading(false);
            pagingRef.current = false;
            return;
          }
          const data = (await res.json()) as {
            videos?: VideoRow[];
            units?: string[];
            next_cursor?: string | null;
          };
          let page = data.videos ?? [];
          const cursorInfo = catalogNextCursor(data, searching);
          let nextCursor = cursorInfo.cursor;
          if (!searching && !cursorInfo.paged && first && page.length >= VIDEO_BROWSE_PAGE) {
            const wide = await videosFetch(listQuery(null, VIDEO_LEGACY_PAGE).path);
            if (cancelled || gen !== listGenRef.current) return;
            if (wide?.ok) {
              const wideData = (await wide.json()) as { videos?: VideoRow[]; units?: string[] };
              page = wideData.videos ?? page;
              if (Array.isArray(wideData.units)) data.units = wideData.units;
              nextCursor = null;
            }
          }
          shownKeyRef.current = key;
          shownUidRef.current = uidRef.current;
          shownScopeRef.current = scope;
          shownBrowseRef.current = browsing ? scope : "";
          showingStored = false;
          setStale(false);
          applyPage(page, nextCursor, first);
          if (Array.isArray(data.units)) setUnitOptions(data.units);
          setFailed(false);
          first = false;
          cursor = nextCursor;
          const opened = openIdRef.current;
          guard += 1;
          if (!opened || page.some((row) => row.youtube_id === opened) || videosRef.current.some((row) => row.youtube_id === opened)) {
            cursor = null;
          }
        } while (cursor && guard < 5);
        if (cancelled || gen !== listGenRef.current) return;
        setRefreshing(false);
        setLoading(false);
        pagingRef.current = false;
      };
      void load();
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(slowTimer);
    };
  }, [applyPage, listQuery, reload, academicYear, branch, semester, query, subject, unit, kind, language]);

  const loadMore = useCallback(() => {
    const cursor = nextCursorRef.current;
    if (!cursor || pagingRef.current) return;
    const gen = listGenRef.current;
    pagingRef.current = true;
    setMoreFailed(false);
    const { path } = listQuery(cursor);
    void videosFetch(path)
      .then(async (res) => {
        if (gen !== listGenRef.current) return;
        if (!res?.ok) {
          setMoreFailed(true);
          notify.error("Couldn't load more videos.", { id: "videos-more" });
          return;
        }
        const data = (await res.json()) as { videos?: VideoRow[]; next_cursor?: string | null };
        applyPage(data.videos ?? [], data.next_cursor ?? null, false);
      })
      .finally(() => {
        if (gen === listGenRef.current) pagingRef.current = false;
      });
  }, [applyPage, listQuery]);

  useEffect(() => {
    if (!shownKeyRef.current || loading || failed) return;
    rememberList(shownKeyRef.current, {
      uid: shownUidRef.current,
      rows: videos,
      cursor: nextCursorRef.current,
      units: unitOptions,
    });
    if (shownBrowseRef.current) saveLastList(shownBrowseRef.current, videos, unitOptions);
  }, [videos, unitOptions, loading, failed]);

  const onView = useCallback((view: VideoView) => {
    // The next page scrolls to its top while this grid is still mounted.
    if (window.location.pathname === "/videos") rememberView(shownKeyRef.current, view);
  }, []);

  useEffect(() => {
    if (!canPublish) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void videosFetch("/v1/videos/requests").then(async (res) => {
        if (cancelled || !res?.ok) return;
        const data = (await res.json()) as { requests?: RequestRow[] };
        setRequests(data.requests ?? []);
      });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [user, canPublish, reload]);

  const openVideo = (youtubeId: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("v", youtubeId);
    const next = `${url.pathname}${url.search}`;
    // Switching video inside the player keeps one history entry, so Close still returns to the list.
    if (openId) window.history.replaceState({ ...window.history.state, v: youtubeId }, "", next);
    else window.history.pushState({ v: youtubeId }, "", next);
    setOpenId(youtubeId);
  };

  const closeVideo = () => {
    setOpenId(null);
    // An entry this page pushed is popped, so Back does not reopen the player.
    if (window.history.state?.v) {
      window.history.back();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("v");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
  };

  const playing = videos.find((video) => video.youtube_id === openId) ?? null;
  const relatedVideos = playing ? videos.filter((video) =>
    video.subject === playing.subject && video.youtube_id !== openId).slice(0, 3) : [];
  const shownRequests = user ? requests : [];

  async function mutate(path: string) {
    const res = await videosFetch(path, { method: "POST", body: {} });
    if (!res) {
      notify.error("The home server didn't answer.");
      return null;
    }
    if (res.status === 401) {
      notify.error("Sign in to do that.");
      return null;
    }
    return res;
  }

  function patchVideo(id: string, patch: Partial<VideoRow>) {
    setVideos((prev) => {
      const next = prev.map((row) => (row.id === id ? { ...row, ...patch } : row));
      videosRef.current = next;
      return next;
    });
  }

  async function vote(video: VideoRow) {
    if (!user) return;
    const wasOn = video.user_vote === 1;
    const nextVote = wasOn ? null : 1;
    patchVideo(video.id, {
      user_vote: nextVote,
      upvotes: Math.max(0, video.upvotes + (wasOn ? -1 : 1)),
    });
    const res = await mutate(`/v1/videos/${video.id}/vote`);
    if (!res?.ok) {
      patchVideo(video.id, { user_vote: video.user_vote ?? null, upvotes: video.upvotes });
      notify.error("Vote didn't save. The count is back.");
      return;
    }
    const data = (await res.json()) as { upvotes: number; user_vote: 1 | null };
    patchVideo(video.id, { upvotes: data.upvotes, user_vote: data.user_vote });
  }

  async function save(video: VideoRow) {
    if (!user) return;
    const wasSaved = Boolean(video.is_saved);
    patchVideo(video.id, { is_saved: !wasSaved });
    const res = await mutate(`/v1/videos/${video.id}/save`);
    if (!res?.ok) {
      patchVideo(video.id, { is_saved: wasSaved });
      notify.error("Save didn't stick. It's back to how it was.");
      return;
    }
    const data = (await res.json()) as { saved: boolean };
    patchVideo(video.id, { is_saved: data.saved });
  }

  async function report(video: VideoRow) {
    if (!user) return;
    patchVideo(video.id, { status: video.status === "hidden" ? "hidden" : "reported" });
    const res = await mutate(`/v1/videos/${video.id}/report`);
    if (!res?.ok) {
      patchVideo(video.id, { status: video.status });
      notify.error("Report didn't save.");
      return;
    }
    const data = (await res.json()) as { changed: boolean; hidden: boolean };
    if (!data.changed) {
      patchVideo(video.id, { status: "reported" });
      notify.success("You already reported this video.");
      return;
    }
    if (data.hidden && !canPublish) {
      setVideos((prev) => {
        const next = prev.filter((row) => row.id !== video.id);
        videosRef.current = next;
        return next;
      });
      if (openId === video.youtube_id) closeVideo();
      notify.success("Reported. This video is hidden.");
      return;
    }
    patchVideo(video.id, { status: data.hidden ? "hidden" : "reported" });
    notify.success("Reported.");
  }

  async function setHidden(video: VideoRow, hidden: boolean) {
    const previous = video.status;
    patchVideo(video.id, { status: hidden ? "hidden" : "visible" });
    const res = await videosFetch(`/v1/videos/${video.id}`, {
      method: "PATCH",
      body: { status: hidden ? "hidden" : "visible" },
    });
    if (!res?.ok) {
      patchVideo(video.id, { status: previous });
      notify.error(hidden ? "Could not hide this video." : "Could not unhide this video.");
    }
  }

  async function decline(id: string) {
    const previous = requests;
    setRequests((prev) => prev.filter((row) => row.id !== id));
    const res = await videosFetch(`/v1/videos/requests/${id}`, {
      method: "PATCH",
      body: { status: "declined" },
    });
    if (!res?.ok) {
      setRequests(previous);
      notify.error("Could not reject that submission.");
    }
  }

  return (
    <PageShell width="wide">
      <PageHeader
        eyebrow={`${branch} · sem ${semester}`}
        title="Videos"
        description="YouTube links for this semester. Search a topic and open the video."
        actions={
          <div className="flex flex-wrap gap-2">
            {user ? (
              <Button type="button" size="sm" variant="secondary" onClick={() => setRequestOpen(true)}>
                Submit a link
              </Button>
            ) : (
              <ButtonLink href={loginHref} size="sm" variant="secondary">
                Submit a link
              </ButtonLink>
            )}
            {canPublish ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setPostSeed({ url: "", subject: subject, requestId: null });
                    setPostOpen(true);
                  }}
                >
                  Post a link
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => setBulkOpen(true)}>
                  Bulk add
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <div className="mt-6 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input
            type="text"
            value={draftQ}
            onChange={(event) => setDraftQ(event.target.value)}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={(event) => {
              setComposing(false);
              setDraftQ(event.currentTarget.value);
            }}
            onKeyDown={(event) => {
              if (isImeKey(event.nativeEvent)) return;
              if (event.key === "Escape") {
                event.preventDefault();
                setDraftQ("");
              }
            }}
            placeholder="Search title, topic, unit, subject, or channel"
            aria-label="Search videos"
            className="pl-9"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
        <button type="button" className="min-h-11 text-sm text-primary sm:hidden" aria-expanded={filtersOpen} aria-controls="video-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
          Filters{[unit, subject, kind, language].some(Boolean) && ` (${[unit, subject, kind, language].filter(Boolean).length})`}
        </button>
        <div id="video-filters" className={`${filtersOpen ? "grid" : "hidden"} sm:grid grid-cols-2 gap-2 lg:grid-cols-4`}>
          <VideoSelect
            id="video-filter-unit"
            value={unit}
            placeholder="All units"
            options={withCurrent(
              [
                { value: "", label: "All units" },
                ...unitOptions.map((name) => ({ value: name, label: name })),
              ],
              unit,
            )}
            onChange={(value) => {
              setUnit(value);
              writeParam("unit", value);
            }}
          />
          <VideoSelect
            id="video-filter-subject"
            value={subject}
            placeholder="All subjects"
            options={[
              { value: "", label: "All subjects" },
              ...subjects.map((name) => ({ value: name, label: name })),
            ]}
            onChange={(value) => {
              setSubject(value);
              writeParam("subject", value);
            }}
          />
          <VideoSelect
            id="video-filter-kind"
            value={kind}
            placeholder="All kinds"
            options={[{ value: "", label: "All kinds" }, ...KINDS]}
            onChange={(value) => {
              setKind(value);
              writeParam("kind", value);
            }}
          />
          <VideoSelect
            id="video-filter-language"
            value={language}
            placeholder="All languages"
            options={[{ value: "", label: "All languages" }, ...LANGUAGES]}
            onChange={(value) => {
              setLanguage(value);
              writeParam("language", value);
            }}
          />
        </div>
      </div>

      {canPublish ? (
        <section className="mt-8 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Submissions</h2>
            <p className="mt-1 text-xs text-muted">
              Approve a link by placing it, or reject it. Only you see this queue.
            </p>
          </div>
          {shownRequests.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-surface px-4 py-6 text-sm text-muted">
              No submissions waiting.
            </p>
          ) : (
            <ul className="space-y-2">
              {shownRequests.map((request) => (
                <li
                  key={request.id}
                  className="rounded-2xl border border-border bg-card px-4 py-3 text-sm shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-medium text-foreground">
                        {request.youtube_url || "No link"}
                      </p>
                      {request.note ? (
                        <p className="text-sm leading-relaxed text-muted">{request.note}</p>
                      ) : (
                        <p className="text-xs text-muted">No note</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setPostSeed({
                            url: request.youtube_url ?? "",
                            subject: request.subject ?? subject,
                            requestId: request.id,
                          });
                          setPostOpen(true);
                        }}
                      >
                        Approve
                      </Button>
                      <Button type="button" size="sm" variant="secondary" onClick={() => void decline(request.id)}>
                        Reject
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Holding the height keeps the footer off screen, so arriving rows do not push it. */}
      <div className={loading ? "mt-6 min-h-svh" : "mt-6"}>
        {loading ? (
          <p className="text-sm text-muted">Loading videos…</p>
        ) : failed ? (
          <ErrorState
            title="Videos are unavailable"
            description="The list is served by the home server. Try again in a moment."
            onRetry={() => setReload((n) => n + 1)}
          />
        ) : videos.length === 0 ? (
          <EmptyState
            icon={<Video className="h-8 w-8" />}
            title="No videos for this semester yet"
            description="Request the topic you want. Aryan posts the YouTube link here."
            action={
              user ? (
                <Button type="button" size="sm" onClick={() => setRequestOpen(true)}>
                  Submit a link
                </Button>
              ) : (
                <ButtonLink href={loginHref} size="sm">
                  Submit a link
                </ButtonLink>
              )
            }
          />
        ) : (
          <VideoWindow
            items={videos}
            getKey={(video) => video.id}
            refreshing={refreshing}
            onNearEnd={loadMore}
            restore={restoreView}
            onView={onView}
            renderItem={(video) => (
              <li key={video.id} data-video-card="" className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
                <button
                  type="button"
                  onClick={() => openVideo(video.youtube_id)}
                  className="group block w-full text-left transition-transform duration-[var(--motion-press)] ease-[var(--ease-out-premium)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
                >
                  <VideoThumb
                    youtubeId={video.youtube_id}
                    fallback={video.thumbnail_url}
                    priority={video.id === videos[0]?.id}
                  />
                  <div className="space-y-1 px-3 pt-2.5">
                    <h2 className="line-clamp-2 text-sm font-semibold leading-5 text-foreground group-hover:underline">
                      {video.title}
                    </h2>
                    <p className="truncate text-xs leading-4 text-muted">{video.channel}</p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {[video.subject, video.unit, video.topic || kindLabel(video.kind)]
                        .filter(Boolean)
                        .map((chip, index) => (
                          <span
                            key={`${chip}-${index}`}
                            className="max-w-full truncate rounded-md bg-surface px-1.5 py-0.5 text-[11px] leading-4 text-muted"
                          >
                            {chip}
                          </span>
                        ))}
                      {video.status === "hidden" ? (
                        <span className="rounded-md bg-surface px-1.5 py-0.5 text-[11px] leading-4 text-muted">
                          Hidden
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
                <div className="mt-1.5 flex flex-wrap gap-0.5 px-1.5 pb-2">
                  {user ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={stale}
                        aria-pressed={video.user_vote === 1}
                        className={`transition-colors duration-150 ${video.user_vote === 1 ? "bg-foreground/15 text-foreground" : ""}`}
                        onClick={() => void vote(video)}
                      >
                        <ThumbsUp className={`h-3.5 w-3.5 ${video.user_vote === 1 ? "fill-current" : ""}`} />
                        {video.upvotes}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={stale}
                        aria-pressed={Boolean(video.is_saved)}
                        className={`transition-colors duration-150 ${video.is_saved ? "bg-foreground/15 text-foreground" : ""}`}
                        onClick={() => void save(video)}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${video.is_saved ? "fill-current" : ""}`} />
                        {video.is_saved ? "Saved" : "Save"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={stale}
                        aria-pressed={video.status === "reported" || video.status === "hidden"}
                        className={`transition-colors duration-150 ${video.status === "reported" ? "bg-foreground/15 text-foreground" : ""}`}
                        onClick={() => void report(video)}
                      >
                        <Flag className="h-3.5 w-3.5" />
                        {video.status === "reported" ? "Reported" : "Report"}
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="px-2 text-xs text-muted">{video.upvotes}</span>
                      <ButtonLink href={loginHref} size="sm" variant="ghost">
                        Sign in to vote
                      </ButtonLink>
                    </>
                  )}
                  {canPublish ? (
                    <>
                      <Button type="button" size="sm" variant="ghost" disabled={stale} onClick={() => setEditing(video)}>
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={stale}
                        onClick={() => void setHidden(video, video.status !== "hidden")}
                      >
                        {video.status === "hidden" ? "Unhide" : "Hide"}
                      </Button>
                    </>
                  ) : null}
                </div>
              </li>
            )}
          />
        )}
        {moreFailed && !loading && !failed ? (
          <div className="flex justify-center">
            <Button type="button" size="sm" variant="secondary" onClick={loadMore}>
              Load more
            </Button>
          </div>
        ) : null}
        {hasMore && !moreFailed && !loading && !failed ? <div aria-hidden className="h-svh" /> : null}
      </div>

      <VideoDialog open={Boolean(openId)} onClose={closeVideo} title={playing?.title ?? "Video"} wide>
        {openId ? (
          <div className="space-y-3">
            <PlayerFrame key={openId} youtubeId={openId} title={playing?.title ?? "YouTube video"} />
            <a
              href={youtubeWatchUrl(openId)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-foreground underline underline-offset-4"
            >
              Open on YouTube
            </a>
            {relatedVideos.length > 0 && (
              <section aria-label="More from this subject" className="grid gap-2 sm:grid-cols-3 pt-3">
                {relatedVideos.map((video) => (
                  <button type="button" key={video.id} onClick={() => openVideo(video.youtube_id)}
                    className="rounded-xl bg-surface p-3 text-left text-sm hover:bg-surface-hover">
                    <span className="block truncate text-xs text-muted mb-1">{video.channel}</span>
                    <span className="line-clamp-2">{video.title}</span>
                  </button>
                ))}
              </section>
            )}
          </div>
        ) : null}
      </VideoDialog>

      <VideoDialog open={requestOpen} onClose={() => setRequestOpen(false)} title="Submit a link">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (requestComposing.current) return;
            void submitRequest(event, {
              academicYear,
              branch,
              semester,
              onDone: () => {
                setRequestOpen(false);
                setReload((n) => n + 1);
              },
            });
          }}
        >
          <Field label="YouTube link" htmlFor="video-request-url">
            <Input
              id="video-request-url"
              name="youtube_url"
              required
              inputMode="url"
              autoComplete="off"
              placeholder="https://www.youtube.com/watch?v=…"
              onCompositionStart={() => {
                requestComposing.current = true;
              }}
              onCompositionEnd={() => {
                requestComposing.current = false;
              }}
            />
          </Field>
          <Field label="Note" htmlFor="video-request-note" hint="Optional. Placement is chosen when the link is approved.">
            <Textarea id="video-request-note" name="note" rows={3} maxLength={1000} />
          </Field>
          <Button type="submit" size="sm">
            Submit
          </Button>
        </form>
      </VideoDialog>

      <VideoDialog
        open={postOpen}
        onClose={() => setPostOpen(false)}
        title={postSeed.requestId ? "Approve submission" : "Post a link"}
      >
        <PostForm
          key={`${postSeed.requestId ?? "new"}:${postSeed.url}`}
          seed={postSeed}
          subjects={subjects}
          academicYear={academicYear}
          branch={branch}
          semester={semester}
          onPosted={() => {
            setPostOpen(false);
            setReload((n) => n + 1);
          }}
        />
      </VideoDialog>

      <VideoDialog open={bulkOpen} onClose={() => setBulkOpen(false)} title="Bulk add">
        <BulkForm
          subjects={subjects}
          academicYear={academicYear}
          branch={branch}
          semester={semester}
          defaultSubject={subject}
          onPosted={() => {
            setBulkOpen(false);
            setReload((n) => n + 1);
          }}
        />
      </VideoDialog>

      <VideoDialog open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit video">
        {editing ? (
          <EditForm
            key={editing.id}
            video={editing}
            subjects={subjects}
            onSaved={() => {
              setEditing(null);
              setReload((n) => n + 1);
            }}
          />
        ) : null}
      </VideoDialog>
    </PageShell>
  );
}

async function submitRequest(
  event: FormEvent<HTMLFormElement>,
  ctx: {
    academicYear: string;
    branch: string;
    semester: number;
    onDone: () => void;
  },
) {
  const form = new FormData(event.currentTarget);
  const youtubeUrl = String(form.get("youtube_url") ?? "").trim();
  if (!parseYouTubeId(youtubeUrl)) {
    notify.error("That doesn't look like a YouTube link.");
    return;
  }
  const res = await videosFetch("/v1/videos/requests", {
    method: "POST",
    body: {
      academic_year: ctx.academicYear,
      branch: ctx.branch,
      semester: ctx.semester,
      note: String(form.get("note") ?? "").trim() || undefined,
      youtube_url: youtubeUrl,
    },
  });
  if (!res) {
    notify.error("The home server didn't answer.");
    return;
  }
  if (!res.ok) {
    notify.error("Could not send that request.");
    return;
  }
  notify.success("Link submitted.");
  ctx.onDone();
}

function PostForm({
  seed,
  subjects,
  academicYear,
  branch,
  semester,
  onPosted,
}: {
  seed: { url: string; subject: string; requestId: string | null };
  subjects: string[];
  academicYear: string;
  branch: string;
  semester: number;
  onPosted: () => void;
}) {
  const [pending, setPending] = useState(false);
  const composing = useRef(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing.current || pending) return;
    const form = new FormData(event.currentTarget);
    const url = String(form.get("url") ?? "").trim();
    if (!parseYouTubeId(url)) {
      notify.error("That doesn't look like a YouTube link.");
      return;
    }
    if (!String(form.get("topic") ?? "").trim()) {
      notify.error("Type a topic name.");
      return;
    }
    if (!String(form.get("subject") ?? "").trim()) {
      notify.error("Choose a subject.");
      return;
    }
    setPending(true);
    const res = await videosFetch("/v1/videos", {
      method: "POST",
      body: {
        url,
        academic_year: academicYear,
        branch,
        semester,
        subject: String(form.get("subject") ?? "").trim(),
        unit: String(form.get("unit") ?? "").trim() || undefined,
        topic: String(form.get("topic") ?? "").trim(),
        kind: String(form.get("kind") ?? "concept"),
        language: String(form.get("language") ?? "en").trim() || "en",
      },
      timeoutMs: 20_000,
    });
    if (!res) {
      setPending(false);
      notify.error("The home server didn't answer.");
      return;
    }
    if (res.status === 409) {
      setPending(false);
      notify.error("That video is already in this subject.");
      return;
    }
    if (res.status === 422) {
      setPending(false);
      notify.error("YouTube didn't return a title for that link.");
      return;
    }
    if (!res.ok) {
      setPending(false);
      notify.error("Could not post that link.");
      return;
    }
    const data = (await res.json()) as { id?: string };
    if (seed.requestId && data.id) {
      await videosFetch(`/v1/videos/requests/${seed.requestId}`, {
        method: "PATCH",
        body: { status: "posted", video_id: data.id },
      });
    }
    setPending(false);
    notify.success("Video posted.");
    onPosted();
  }

  return (
    <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
      <Field label="YouTube link" htmlFor="video-post-url">
        <Input
          id="video-post-url"
          name="url"
          required
          defaultValue={seed.url}
          inputMode="url"
          autoComplete="off"
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
        />
      </Field>
      <Field label="Subject" htmlFor="video-post-subject">
        <NamedSelect
          id="video-post-subject"
          name="subject"
          defaultValue={seed.subject}
          options={subjects.map((name) => ({ value: name, label: name }))}
          placeholder="Subject"
          allowCustom
        />
      </Field>
      <Field label="Unit" htmlFor="video-post-unit" hint="Groups this video. Leave blank if it has no unit yet.">
        <Input id="video-post-unit" name="unit" maxLength={80} autoComplete="off" />
      </Field>
      <Field label="Topic" htmlFor="video-post-topic" hint="Type the name students will search for.">
        <Input id="video-post-topic" name="topic" required maxLength={200} autoComplete="off" />
      </Field>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field label="Kind" htmlFor="video-post-kind">
          <NamedSelect id="video-post-kind" name="kind" defaultValue="concept" options={[...KINDS]} />
        </Field>
        <Field label="Language" htmlFor="video-post-language">
          <NamedSelect
            id="video-post-language"
            name="language"
            defaultValue="en"
            options={[...LANGUAGES]}
            allowCustom
          />
        </Field>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Publishing…" : seed.requestId ? "Publish" : "Post"}
      </Button>
    </form>
  );
}

function BulkForm({
  subjects,
  academicYear,
  branch,
  semester,
  defaultSubject,
  onPosted,
}: {
  subjects: string[];
  academicYear: string;
  branch: string;
  semester: number;
  defaultSubject: string;
  onPosted: () => void;
}) {
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    if (!String(form.get("topic") ?? "").trim()) {
      notify.error("Type a topic name.");
      return;
    }
    if (!String(form.get("subject") ?? "").trim()) {
      notify.error("Choose a subject.");
      return;
    }
    setPending(true);
    const res = await videosFetch("/v1/videos/bulk", {
      method: "POST",
      body: {
        urls: String(form.get("urls") ?? ""),
        academic_year: academicYear,
        branch,
        semester,
        subject: String(form.get("subject") ?? "").trim(),
        unit: String(form.get("unit") ?? "").trim() || undefined,
        topic: String(form.get("topic") ?? "").trim(),
        kind: String(form.get("kind") ?? "concept"),
        language: String(form.get("language") ?? "en").trim() || "en",
      },
      timeoutMs: 60_000,
    });
    setPending(false);
    if (!res?.ok) {
      notify.error("Bulk add failed.");
      return;
    }
    const data = (await res.json()) as { results?: Array<{ id?: string; error?: string }> };
    const posted = data.results?.filter((item) => item.id).length ?? 0;
    const failed = (data.results?.length ?? 0) - posted;
    notify.success(`${posted} posted${failed ? `, ${failed} skipped` : ""}.`);
    onPosted();
  }

  return (
    <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
      <Field label="Links" htmlFor="video-bulk-urls" hint="One YouTube URL per line, up to 50.">
        <Textarea id="video-bulk-urls" name="urls" required rows={5} />
      </Field>
      <Field label="Subject" htmlFor="video-bulk-subject">
        <NamedSelect
          id="video-bulk-subject"
          name="subject"
          defaultValue={defaultSubject}
          options={subjects.map((name) => ({ value: name, label: name }))}
          placeholder="Subject"
          allowCustom
        />
      </Field>
      <Field label="Unit" htmlFor="video-bulk-unit" hint="Every link in this batch uses this unit.">
        <Input id="video-bulk-unit" name="unit" maxLength={80} autoComplete="off" />
      </Field>
      <Field label="Topic" htmlFor="video-bulk-topic" hint="The name students will search for.">
        <Input id="video-bulk-topic" name="topic" required maxLength={200} autoComplete="off" />
      </Field>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field label="Kind" htmlFor="video-bulk-kind">
          <NamedSelect id="video-bulk-kind" name="kind" defaultValue="concept" options={[...KINDS]} />
        </Field>
        <Field label="Language" htmlFor="video-bulk-language">
          <NamedSelect
            id="video-bulk-language"
            name="language"
            defaultValue="en"
            options={[...LANGUAGES]}
            allowCustom
          />
        </Field>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Posting…" : "Post all"}
      </Button>
    </form>
  );
}

function NamedSelect({
  id,
  name,
  defaultValue,
  options,
  placeholder = "Select",
  allowCustom = false,
}: {
  id: string;
  name: string;
  defaultValue: string;
  options: VideoOption[];
  placeholder?: string;
  allowCustom?: boolean;
}) {
  const [value, setValue] = useState(defaultValue);
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <VideoSelect
        id={id}
        value={value}
        options={withCurrent(options, value)}
        placeholder={placeholder}
        allowCustom={allowCustom}
        onChange={setValue}
      />
    </>
  );
}

/** The dialog paints first. The YouTube frame starts on the next frame. */
function PlayerFrame({ youtubeId, title }: { youtubeId: string; title: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [youtubeId]);
  return (
    <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
      {ready ? (
        <iframe
          src={nocookieEmbedUrl(youtubeId)}
          title={title}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      ) : null}
    </div>
  );
}

function EditForm({
  video,
  subjects,
  onSaved,
}: {
  video: VideoRow;
  subjects: string[];
  onSaved: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [subject, setSubject] = useState(video.subject);
  const [kind, setKind] = useState(video.kind);
  const [language, setLanguage] = useState(video.language);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const url = String(form.get("url") ?? "").trim();
    if (url && !parseYouTubeId(url)) {
      notify.error("That doesn't look like a YouTube link.");
      return;
    }
    if (!subject.trim() || !String(form.get("title") ?? "").trim()) {
      notify.error("Title and subject are required.");
      return;
    }
    setPending(true);
    const res = await videosFetch(`/v1/videos/${video.id}`, {
      method: "PATCH",
      body: {
        title: String(form.get("title") ?? "").trim(),
        channel: String(form.get("channel") ?? "").trim(),
        subject: subject.trim(),
        unit: String(form.get("unit") ?? "").trim() || null,
        topic: String(form.get("topic") ?? "").trim() || null,
        kind,
        language: language.trim() || "en",
        url: url || undefined,
      },
    });
    setPending(false);
    if (!res) {
      notify.error("The home server didn't answer.");
      return;
    }
    if (res.status === 409) {
      notify.error("That subject already has this video.");
      return;
    }
    const data = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
    if (!res.ok) {
      notify.error(
        data?.error === "different_video"
          ? "That link is a different video. Post it as a new one."
          : "Could not save those changes.",
      );
      return;
    }
    notify.success("Video updated.");
    onSaved();
  }

  return (
    <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
      <Field label="Title" htmlFor="video-edit-title">
        <Input id="video-edit-title" name="title" required maxLength={300} defaultValue={video.title} />
      </Field>
      <Field label="Channel" htmlFor="video-edit-channel">
        <Input id="video-edit-channel" name="channel" maxLength={200} defaultValue={video.channel} />
      </Field>
      <Field label="YouTube link" htmlFor="video-edit-url" hint="Only if it is the same video. A different link needs a new post.">
        <Input
          id="video-edit-url"
          name="url"
          defaultValue={youtubeWatchUrl(video.youtube_id)}
          inputMode="url"
          autoComplete="off"
        />
      </Field>
      <Field label="Subject" htmlFor="video-edit-subject">
        <VideoSelect
          id="video-edit-subject"
          value={subject}
          allowCustom
          placeholder="Subject"
          options={withCurrent(
            subjects.map((name) => ({ value: name, label: name })),
            subject,
          )}
          onChange={setSubject}
        />
      </Field>
      <Field label="Unit" htmlFor="video-edit-unit">
        <Input id="video-edit-unit" name="unit" maxLength={80} defaultValue={video.unit ?? ""} autoComplete="off" />
      </Field>
      <Field label="Topic" htmlFor="video-edit-topic" hint="Free text. Search matches this name.">
        <Input id="video-edit-topic" name="topic" maxLength={200} defaultValue={video.topic ?? ""} autoComplete="off" />
      </Field>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field label="Kind" htmlFor="video-edit-kind">
          <VideoSelect
            id="video-edit-kind"
            value={kind}
            options={withCurrent([...KINDS], kind)}
            onChange={setKind}
          />
        </Field>
        <Field label="Language" htmlFor="video-edit-language">
          <VideoSelect
            id="video-edit-language"
            value={language}
            allowCustom
            options={withCurrent([...LANGUAGES], language)}
            onChange={setLanguage}
          />
        </Field>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
