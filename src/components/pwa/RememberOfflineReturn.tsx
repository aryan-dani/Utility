"use client";

import { useEffect } from "react";
import { rememberOfflineReturnPath } from "@/lib/pwa/offlineReturn";

/**
 * Capture where the student was trying to go before the offline shell.
 * document.referrer is same-origin for in-app navigations that landed here.
 */
export function RememberOfflineReturn() {
  useEffect(() => {
    try {
      const ref = document.referrer;
      if (!ref) return;
      const url = new URL(ref);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === "/~offline") return;
      rememberOfflineReturnPath(`${url.pathname}${url.search}${url.hash}`);
    } catch {
      /* ignore */
    }
  }, []);

  return null;
}
