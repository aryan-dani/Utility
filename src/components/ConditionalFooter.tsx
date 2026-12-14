"use client";

import { usePathname } from "next/navigation";
import Footer from "./Footer";

/** Chrome-less surfaces — hide the site footer. */
const HIDE_FOOTER_PREFIXES = [
  "/resources",
  "/planner",
  "/srs",
  "/notes",
  "/clipboard",
  "/timer",
  "/login",
  "/signup",
  "/admin",
  "/ask",
  "/~offline",
];

export default function ConditionalFooter() {
  const pathname = usePathname();

  if (!pathname) return <Footer />;

  const hide = HIDE_FOOTER_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (hide) return null;

  return <Footer />;
}
