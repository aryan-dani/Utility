"use client";

import { m as motion } from "framer-motion";
import { useMotionSafe } from "@/lib/motion";

export function FadeIn({
  children,
  delay = 0,
  y = 8,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const { reduce, springSoft } = useMotionSafe();
  return (
    <motion.div
      suppressHydrationWarning
      initial={reduce ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        ...springSoft,
        delay: reduce ? 0 : delay,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ScaleButton({
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  children: React.ReactNode;
}) {
  const { reduce, press, hoverLift, spring } = useMotionSafe();
  return (
    <motion.button
      suppressHydrationWarning
      whileHover={reduce ? undefined : { ...hoverLift, scale: 1.01 }}
      whileTap={reduce ? undefined : press}
      transition={spring}
      className={className}
      {...(props as object)}
    >
      {children}
    </motion.button>
  );
}
