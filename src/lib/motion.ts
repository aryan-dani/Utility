import { useReducedMotion } from "framer-motion";

/** Brand ease — shared by Framer and CSS (`--ease-out-premium`). */
export const MOTION_EASE = [0.16, 1, 0.3, 1] as const;
export const MOTION_EASE_EXIT = [0.4, 0, 1, 1] as const;

/** Springs have CSS twins in `app/motion.css`. Change both together. */
export const MOTION_SPRING = {
  /** Selection pills, dialogs, menus: settles without a visible bounce. */
  snappy: { type: "spring" as const, stiffness: 520, damping: 38 },
  /** Toasts and floating glass: a small, single overshoot. */
  liquid: { type: "spring" as const, stiffness: 380, damping: 26 },
  /** Edge-attached panels, which must not overshoot and show a gap. */
  sheet: { type: "spring" as const, stiffness: 420, damping: 41 },
};

export const MOTION = {
  duration: {
    /** Press feedback */
    instant: 0.08,
    /** Tooltips, menus, chevrons, exits */
    fast: 0.12,
    /** Overlays, dialogs, popovers */
    base: 0.18,
    /** Page / section enter */
    enter: 0.28,
    /** SRS flip */
    slow: 0.32,
  },
  ease: MOTION_EASE,
  spring: MOTION_SPRING.snappy,
  springSoft: MOTION_SPRING.liquid,
  press: { scale: 0.97 },
  hoverLift: { y: -2 },
  stagger: { children: 0.05, delay: 0.02 },
};

const exit = (duration: number) => ({ duration, ease: MOTION_EASE_EXIT });
const enterFade = { duration: MOTION.duration.fast, ease: MOTION_EASE };

/**
 * Overlay presets animate only `opacity` and a whole `transform` string, so the
 * compositor can run them while the main thread renders the overlay's content.
 */
function overlay(from: string, to: string, leave: string, spring: object, leaveDuration: number) {
  return {
    initial: { opacity: 0, transform: from },
    animate: { opacity: 1, transform: to, transition: { ...spring, opacity: enterFade } },
    exit: { opacity: 0, transform: leave, transition: exit(leaveDuration) },
  };
}

const PRESETS = {
  fade: {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: enterFade },
    exit: { opacity: 0, transition: exit(MOTION.duration.fast) },
  },
  pop: overlay(
    "translateY(10px) scale(0.96)",
    "translateY(0px) scale(1)",
    "translateY(6px) scale(0.98)",
    MOTION_SPRING.snappy,
    0.13,
  ),
  sheet: {
    initial: { transform: "translateY(100%)" },
    animate: { transform: "translateY(0%)", transition: MOTION_SPRING.sheet },
    exit: { transform: "translateY(100%)", transition: exit(MOTION.duration.base) },
  },
  menu: overlay(
    "translateY(4px) scale(0.97)",
    "translateY(0px) scale(1)",
    "translateY(2px) scale(0.98)",
    MOTION_SPRING.snappy,
    0.1,
  ),
  tooltip: overlay(
    "translateX(-6px) scale(0.94)",
    "translateX(0px) scale(1)",
    "translateX(-3px) scale(0.96)",
    MOTION_SPRING.snappy,
    0.08,
  ),
};

const STILL = {
  fade: { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 1 } },
  pop: { initial: false as const, animate: { opacity: 1 }, exit: undefined },
  sheet: { initial: false as const, animate: { opacity: 1 }, exit: undefined },
  menu: { initial: false as const, animate: { opacity: 1 }, exit: undefined },
  tooltip: { initial: false as const, animate: { opacity: 1 }, exit: undefined },
};

export type MotionSafe = ReturnType<typeof useMotionSafe>;

export function useMotionSafe() {
  const reduce = Boolean(useReducedMotion());
  const duration = {
    instant: reduce ? 0 : MOTION.duration.instant,
    fast: reduce ? 0 : MOTION.duration.fast,
    base: reduce ? 0 : MOTION.duration.base,
    enter: reduce ? 0 : MOTION.duration.enter,
    slow: reduce ? 0 : MOTION.duration.slow,
  };

  return {
    reduce,
    ...(reduce ? STILL : PRESETS),
    /** Default overlay duration (base) */
    duration: duration.base,
    durations: duration,
    ease: MOTION.ease,
    spring: MOTION.spring,
    springSoft: MOTION.springSoft,
    press: MOTION.press,
    hoverLift: MOTION.hoverLift,
    stagger: reduce ? { children: 0, delay: 0 } : MOTION.stagger,
  };
}
