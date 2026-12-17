"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { m as motion } from "framer-motion";
import {
  Brain,
  Coffee,
  Flame,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { FadeIn } from "@/components/Animations";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { Segmented } from "@/components/ui/Segmented";
import {
  clearFocusRun,
  readFocusRun,
  tryClaimFocusCompletion,
  writeFocusRun,
} from "@/lib/focusTimer";
import { useMotionSafe } from "@/lib/motion";
import {
  formatTime,
  getDurationSeconds,
  sanitizeDuration,
  type TimerMode,
} from "@/lib/timer/types";

const CIRCLE_RADIUS = 46;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS;

export interface TimerResetSignal {
  nonce: number;
  mode: TimerMode;
  autoStart: boolean;
}

interface TimerDialCardProps {
  mode: TimerMode;
  isActive: boolean;
  sessions: number;
  workTime: number | string;
  breakTime: number | string;
  longBreakTime: number | string;
  taskText: string | null;
  muted: boolean;
  isFocusMode: boolean;
  startParam: boolean;
  resetSignal: TimerResetSignal;
  onModeSwitch: (nextMode: TimerMode) => void;
  onActiveChange: (active: boolean) => void;
  onSessionComplete: (completedMode: TimerMode, workDurationMins: number) => TimerMode;
  onRestoreRun: (restoredMode: TimerMode) => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onToggleFocusMode: () => void;
}

export function TimerDialCard({
  mode,
  isActive,
  sessions,
  workTime,
  breakTime,
  longBreakTime,
  taskText,
  muted,
  isFocusMode,
  startParam,
  resetSignal,
  onModeSwitch,
  onActiveChange,
  onSessionComplete,
  onRestoreRun,
  onToggleMute,
  onOpenSettings,
  onToggleFocusMode,
}: TimerDialCardProps) {
  const motionSafe = useMotionSafe();
  const [timeLeft, setTimeLeft] = useState(() =>
    getDurationSeconds(mode, workTime, breakTime, longBreakTime),
  );

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const deadlineRef = useRef<number | null>(null);
  const timeLeftRef = useRef(timeLeft);
  const completionAudioRef = useRef<HTMLAudioElement | null>(null);
  const restoredOnceRef = useRef(false);
  const lastNonceRef = useRef(resetSignal.nonce);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  const totalTime = getDurationSeconds(mode, workTime, breakTime, longBreakTime);
  const progress = Math.min(100, Math.max(0, ((totalTime - timeLeft) / totalTime) * 100));
  const strokeDashoffset = CIRCLE_CIRCUMFERENCE - (CIRCLE_CIRCUMFERENCE * progress) / 100;

  const decodedTaskText = useMemo(() => {
    if (!taskText) return null;
    try {
      return decodeURIComponent(taskText);
    } catch {
      return taskText;
    }
  }, [taskText]);

  const themeColorClass = useMemo(() => {
    if (mode === "work") return "text-foreground border-foreground/20 bg-foreground/5";
    if (mode === "break") return "text-muted-hover border-muted/20 bg-muted/5";
    return "text-muted border-muted/20 bg-muted/5";
  }, [mode]);

  const strokeColorClass = useMemo(() => {
    if (mode === "work") return "stroke-primary";
    if (mode === "break") return "stroke-muted-hover";
    return "stroke-muted";
  }, [mode]);

  const playCompletionSound = useCallback(() => {
    if (muted) return;
    if (!completionAudioRef.current) {
      completionAudioRef.current = new Audio(
        "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3",
      );
    }
    completionAudioRef.current.play().catch(() => {});
  }, [muted]);

  // Restore any active cross-page focus run once on initial mount
  useEffect(() => {
    if (restoredOnceRef.current) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || restoredOnceRef.current) return;
      restoredOnceRef.current = true;
      if (startParam) return;
      const existing = readFocusRun();
      if (!existing || existing.endsAt <= Date.now()) return;
      deadlineRef.current = existing.endsAt;
      const remaining = Math.max(1, Math.ceil((existing.endsAt - Date.now()) / 1000));
      timeLeftRef.current = remaining;
      setTimeLeft(remaining);
      onRestoreRun(existing.mode);
      onActiveChange(true);
    });
    return () => {
      cancelled = true;
    };
  }, [onActiveChange, onRestoreRun, startParam]);

  // Apply explicit reset / mode switch / URL-param transitions cleanly
  useEffect(() => {
    if (resetSignal.nonce === lastNonceRef.current) return;
    lastNonceRef.current = resetSignal.nonce;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const nextSeconds = getDurationSeconds(
        resetSignal.mode,
        workTime,
        breakTime,
        longBreakTime,
      );
      deadlineRef.current = resetSignal.autoStart
        ? Date.now() + nextSeconds * 1000
        : null;
      timeLeftRef.current = nextSeconds;
      setTimeLeft(nextSeconds);
    });
    return () => {
      cancelled = true;
    };
  }, [breakTime, longBreakTime, resetSignal, workTime]);

  const finishCountdown = useCallback(() => {
    deadlineRef.current = null;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const claimed = tryClaimFocusCompletion();
    clearFocusRun();
    playCompletionSound();

    const durationMins = sanitizeDuration(workTime);
    const shouldCreditWork = mode === "work" && (claimed !== null || true);
    // Delegate completion accounting strictly through onSessionComplete;
    // tryClaimFocusCompletion() guarantees FocusTimerPill skips duplicate logging.
    void shouldCreditWork;
    const nextMode = onSessionComplete(mode, durationMins);
    const nextSeconds = getDurationSeconds(
      nextMode,
      workTime,
      breakTime,
      longBreakTime,
    );
    timeLeftRef.current = nextSeconds;
    setTimeLeft(nextSeconds);
    onActiveChange(false);

    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      new Notification("Focus Session Complete", {
        body: mode === "work" ? "Time for a break!" : "Break is over, back to work!",
        icon: "/utility-logo.webp",
      });
    }
  }, [
    breakTime,
    longBreakTime,
    mode,
    onActiveChange,
    onSessionComplete,
    playCompletionSound,
    workTime,
  ]);

  // Write global focus-run pill state & manage countdown interval ONLY inside this component
  useEffect(() => {
    if (!isActive) return;

    const endsAt = deadlineRef.current ?? Date.now() + timeLeftRef.current * 1000;
    deadlineRef.current = endsAt;
    writeFocusRun({
      mode,
      endsAt,
      label: decodedTaskText || (mode === "work" ? "Focus" : "Break"),
      minutes: Math.max(1, Math.round((endsAt - Date.now()) / 60000)),
      logged: false,
    });

    timerRef.current = setInterval(() => {
      const end = deadlineRef.current;
      if (end == null) return;
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setTimeLeft((prev) => (prev === remaining ? prev : remaining));
      if (remaining === 0) {
        finishCountdown();
      }
    }, 250);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [decodedTaskText, finishCountdown, isActive, mode]);

  // Document title sync isolated to the dial so side cards do not touch DOM title
  useEffect(() => {
    if (isActive) {
      const modeLabel =
        mode === "work" ? "Work" : mode === "break" ? "Short Break" : "Long Break";
      document.title = `(${formatTime(timeLeft)}) ${modeLabel} | Utility`;
    } else {
      document.title = "Focus Timer | Utility";
    }
  }, [isActive, mode, timeLeft]);

  useEffect(() => {
    return () => {
      document.title = "Utility";
    };
  }, []);

  const handleToggleTimer = () => {
    if (isActive) {
      if (deadlineRef.current != null) {
        const remaining = Math.max(
          0,
          Math.ceil((deadlineRef.current - Date.now()) / 1000),
        );
        timeLeftRef.current = remaining;
        setTimeLeft(remaining);
        deadlineRef.current = null;
      }
      clearFocusRun();
      onActiveChange(false);
      return;
    }

    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      void Notification.requestPermission();
    }
    deadlineRef.current = Date.now() + timeLeftRef.current * 1000;
    onActiveChange(true);
  };

  const handleResetTimer = () => {
    deadlineRef.current = null;
    clearFocusRun();
    onActiveChange(false);
    timeLeftRef.current = totalTime;
    setTimeLeft(totalTime);
  };

  return (
    <div className="timer-panel flex-1 flex flex-col items-center max-w-md w-full">
      <FadeIn className="w-full mb-6 flex flex-col items-center">
        <div
          className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-2xs font-semibold uppercase tracking-wider mb-4 border ${themeColorClass}`}
        >
          {mode === "work" ? <Brain className="w-3 h-3" /> : <Coffee className="w-3 h-3" />}
          {mode === "work" ? "Deep Work Session" : mode === "break" ? "Short Break" : "Long Break"}
        </div>
        <PageHeader
          className="text-center sm:flex-col sm:items-center [&_h1]:mx-auto [&_p]:mx-auto"
          title="Stay focused"
          description="Pomodoro tracker optimized for your weekly targets."
        />
        <Segmented
          className="mt-5 w-[min(100%,16.5rem)]"
          size="sm"
          aria-label="Timer mode"
          value={mode}
          onChange={onModeSwitch}
          options={[
            { value: "work", label: "Focus" },
            { value: "break", label: "Break" },
            { value: "longBreak", label: "Long" },
          ]}
        />
      </FadeIn>

      {decodedTaskText && (
        <FadeIn
          delay={0.05}
          className="w-full mb-8 bg-surface/60 border border-border rounded-2xl p-4 flex items-center gap-3"
        >
          <div className="w-8 h-8 rounded-lg bg-background border border-border flex items-center justify-center text-primary shrink-0">
            <Flame className="w-4 h-4 fill-current" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted">
              Focused Task
            </p>
            <p className="text-xs font-semibold text-foreground truncate">{decodedTaskText}</p>
          </div>
        </FadeIn>
      )}

      <FadeIn delay={0.1} className="relative mb-8 flex items-center justify-center">
        <div data-running={isActive} className="timer-face relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
          {isActive && !motionSafe.reduce && (
            <motion.div
              initial={{ scale: 0.96, opacity: 0.1 }}
              animate={{ scale: 1.04, opacity: [0.1, 0.2, 0.1] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              className="absolute inset-[-12px] rounded-full border border-foreground/[0.08] pointer-events-none"
            />
          )}

          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
            <circle
              cx="50"
              cy="50"
              r={CIRCLE_RADIUS}
              className="fill-none stroke-foreground/15"
              strokeWidth="1.3"
            />
            <circle
              cx="50"
              cy="50"
              r={CIRCLE_RADIUS}
              className={`fill-none transition-[stroke-dashoffset] duration-200 ease-linear ${strokeColorClass}`}
              strokeWidth="1.6"
              strokeDasharray={CIRCLE_CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-5xl sm:text-6xl font-display tabular-nums tracking-tight text-foreground">
              {formatTime(timeLeft)}
            </span>
            <div className="flex items-center gap-2.5 mt-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-2.5 h-2.5 rounded-full border border-foreground/30 transition-colors duration-300 ${
                    idx < sessions % 4 ? "bg-foreground border-foreground" : "bg-transparent"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </FadeIn>

      <FadeIn delay={0.2} className="w-full space-y-6 flex flex-col items-center">
        <div className="timer-controls flex items-center justify-center gap-2 sm:gap-3">
          <IconButton
            variant="secondary"
            size="lg"
            label="Reset timer"
            onClick={handleResetTimer}
          >
            <RotateCcw className="w-5 h-5" />
          </IconButton>
          <Button
            size="lg"
            variant={isActive ? "secondary" : "primary"}
            onClick={handleToggleTimer}
            className="min-w-24 sm:min-w-[8.5rem]"
            aria-label={isActive ? "Pause timer" : "Start timer"}
          >
            {isActive ? "Pause" : "Start"}
          </Button>
          <IconButton
            variant="secondary"
            size="lg"
            label={muted ? "Unmute completion sound" : "Mute completion sound"}
            onClick={onToggleMute}
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </IconButton>
          <IconButton
            variant="secondary"
            size="lg"
            label="Timer settings"
            onClick={onOpenSettings}
          >
            <Settings2 className="w-5 h-5" />
          </IconButton>
        </div>
        <Button
          variant={isFocusMode ? "primary" : "secondary"}
          onClick={onToggleFocusMode}
        >
          <ShieldCheck className="w-4 h-4" />
          {isFocusMode ? "Exit focus mode" : "Enter focus mode"}
        </Button>
      </FadeIn>
    </div>
  );
}
