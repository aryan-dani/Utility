"use client";

import { m as motion } from "framer-motion";
import { useMotionSafe } from "@/lib/motion";

export function FadeIn({
  children,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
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
