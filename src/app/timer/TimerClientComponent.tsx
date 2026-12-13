"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FadeIn } from "@/components/Animations";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { AmbientSoundCard } from "@/components/timer/AmbientSoundCard";
import {
  TimerDialCard,
  type TimerResetSignal,
} from "@/components/timer/TimerDialCard";
import { TimerStatsCard } from "@/components/timer/TimerStatsCard";
import { WeeklyFocusChartCard } from "@/components/timer/WeeklyFocusChartCard";
import { logActivity, localDateKey } from "@/lib/activity";
import { clearFocusRun } from "@/lib/focusTimer";
import { auth } from "@/lib/firebase/auth";
import { incrementTaskFocus } from "@/lib/plannerStorage";
import type { FocusLog, TimerMode } from "@/lib/timer/types";

const TimerSettingsModal = dynamic(
  () =>
    import("@/components/timer/TimerSettingsModal").then((m) => m.TimerSettingsModal),
  { ssr: false },
);

const FocusGuardModal = dynamic(
  () => import("@/components/timer/FocusGuardModal").then((m) => m.FocusGuardModal),
  { ssr: false },
);

export default function TimerClient() {
  const searchParams = useSearchParams();
  const taskId = searchParams.get("taskId");
  const taskText = searchParams.get("taskText");
  const day = searchParams.get("day");
  const modeParam = searchParams.get("mode") as TimerMode | null;
  const startParam = searchParams.get("start") === "true";
  const timerParamKey = `${modeParam ?? ""}:${startParam}`;

  const [mode, setMode] = useState<TimerMode>("work");
  const [isActive, setIsActive] = useState(false);
  const [sessions, setSessions] = useState(0);
  const [muted, setMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [focusLogs, setFocusLogs] = useState<FocusLog[]>([]);

  const [workTime, setWorkTime] = useState<number | string>(25);
  const [breakTime, setBreakTime] = useState<number | string>(5);
  const [longBreakTime, setLongBreakTime] = useState<number | string>(15);

  const [isFocusMode, setIsFocusMode] = useState(false);
  const [distractions, setDistractions] = useState(0);
  const [showFocusWarning, setShowFocusWarning] = useState(false);

  const [resetSignal, setResetSignal] = useState<TimerResetSignal>({
    nonce: 0,
    mode: "work",
    autoStart: false,
  });

  const lastAppliedParamKeyRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const sessionsSaved = localStorage.getItem("utility_focus_sessions");
        if (sessionsSaved) {
          const n = parseInt(sessionsSaved, 10);
          if (Number.isFinite(n) && n >= 0) setSessions(n);
        }
      } catch {
        /* ignore */
      }
      try {
        const logsSaved = localStorage.getItem("utility_focus_logs");
        if (logsSaved) setFocusLogs(JSON.parse(logsSaved) as FocusLog[]);
      } catch {
        /* ignore */
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync URL ?mode=...&start=... cleanly inside an effect without render-time setState
  useEffect(() => {
    if (
      !modeParam ||
      (modeParam !== "work" && modeParam !== "break" && modeParam !== "longBreak")
    ) {
      return;
    }
    if (lastAppliedParamKeyRef.current === timerParamKey) return;
    lastAppliedParamKeyRef.current = timerParamKey;

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setMode(modeParam);
      setIsActive(startParam);
      setResetSignal((prev) => ({
        nonce: prev.nonce + 1,
        mode: modeParam,
        autoStart: startParam,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [modeParam, startParam, timerParamKey]);

  useEffect(() => {
    try {
      localStorage.setItem("utility_focus_sessions", String(sessions));
    } catch {
      /* ignore */
    }
  }, [sessions]);

  // Focus Mode activity & fullscreen listeners
  useEffect(() => {
    if (!isFocusMode) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setDistractions((prev) => prev + 1);
        setShowFocusWarning(true);
      }
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setDistractions((prev) => prev + 1);
        setShowFocusWarning(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.body.classList.add("focus-mode-active");

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.body.classList.remove("focus-mode-active");
    };
  }, [isFocusMode]);

  const enterFocusMode = useCallback(async () => {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      /* fallback when fullscreen is blocked */
    }
    setIsFocusMode(true);
    setDistractions(0);
    setShowFocusWarning(false);
  }, []);

  const exitFocusMode = useCallback(async () => {
    setIsFocusMode(false);
    setShowFocusWarning(false);
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        /* ignore */
      }
    }
  }, []);

  const resumeFocus = useCallback(async () => {
    setShowFocusWarning(false);
    if (!document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        /* ignore */
      }
    }
  }, []);

  const switchMode = useCallback((nextMode: TimerMode) => {
    clearFocusRun();
    setMode(nextMode);
    setIsActive(false);
    setResetSignal((prev) => ({
      nonce: prev.nonce + 1,
      mode: nextMode,
      autoStart: false,
    }));
  }, []);

  const handleRestoreRun = useCallback((restoredMode: TimerMode) => {
    setMode(restoredMode);
  }, []);

  const handleSessionComplete = useCallback(
    (completedMode: TimerMode, durationMins: number): TimerMode => {
      if (completedMode === "work") {
        const nextSessions = sessions + 1;
        setSessions(nextSessions);

        logActivity("focus_timer_completed", 1);

        const today = localDateKey();
        setFocusLogs((prev) => {
          const idx = prev.findIndex((l) => l.date === today);
          const next =
            idx !== -1
              ? prev.map((item, i) =>
                  i === idx ? { ...item, minutes: item.minutes + durationMins } : item,
                )
              : [...prev, { date: today, minutes: durationMins }];
          try {
            localStorage.setItem("utility_focus_logs", JSON.stringify(next));
          } catch {
            /* ignore */
          }
          return next;
        });

        if (taskId && day) {
          try {
            incrementTaskFocus(day, taskId, durationMins, auth.currentUser?.uid);
          } catch {
            /* ignore */
          }
        }

        const nextMode: TimerMode = nextSessions % 4 === 0 ? "longBreak" : "break";
        setMode(nextMode);
        return nextMode;
      }

      setMode("work");
      return "work";
    },
    [day, sessions, taskId],
  );

  const todayMinutes = useMemo(() => {
    const today = localDateKey();
    return focusLogs.find((l) => l.date === today)?.minutes ?? 0;
  }, [focusLogs]);

  const applySettings = useCallback(() => {
    clearFocusRun();
    setShowSettings(false);
    setIsActive(false);
    setResetSignal((prev) => ({
      nonce: prev.nonce + 1,
      mode,
      autoStart: false,
    }));
  }, [mode]);

  return (
    <PageShell className="flex flex-col md:flex-row items-center justify-center gap-12">
      <TimerDialCard
        mode={mode}
        isActive={isActive}
        sessions={sessions}
        workTime={workTime}
        breakTime={breakTime}
        longBreakTime={longBreakTime}
        taskText={taskText}
        muted={muted}
        isFocusMode={isFocusMode}
        startParam={startParam}
        resetSignal={resetSignal}
        onModeSwitch={switchMode}
        onActiveChange={setIsActive}
        onSessionComplete={handleSessionComplete}
        onRestoreRun={handleRestoreRun}
        onToggleMute={() => setMuted((m) => !m)}
        onOpenSettings={() => setShowSettings(true)}
        onToggleFocusMode={isFocusMode ? exitFocusMode : enterFocusMode}
      />

      <FadeIn delay={0.3} className="flex-1 w-full max-w-sm space-y-6">
        <TimerStatsCard sessions={sessions} todayMinutes={todayMinutes} />
        <WeeklyFocusChartCard focusLogs={focusLogs} />
        <AmbientSoundCard isActive={isActive} />
      </FadeIn>

      {showSettings && (
        <TimerSettingsModal
          open={showSettings}
          workTime={workTime}
          breakTime={breakTime}
          longBreakTime={longBreakTime}
          onWorkTimeChange={setWorkTime}
          onBreakTimeChange={setBreakTime}
          onLongBreakTimeChange={setLongBreakTime}
          onApply={applySettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {(showFocusWarning || isFocusMode) && (
        <FocusGuardModal
          open={showFocusWarning}
          distractions={distractions}
          onResume={resumeFocus}
          onExit={exitFocusMode}
        />
      )}
    </PageShell>
  );
}
