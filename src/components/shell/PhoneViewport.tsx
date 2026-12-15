"use client";

import { useEffect } from "react";
import { useIsStandalone } from "@/lib/pwa/displayMode";

const TEXT_ENTRY = 'textarea, input:not([type]), input:is([type="text"],[type="search"],[type="email"],[type="password"],[type="number"],[type="tel"],[type="url"]), [contenteditable="true"]';

export function PhoneViewport() {
  const standalone = useIsStandalone();

  useEffect(() => {
    document.documentElement.toggleAttribute("data-installed-app", standalone);
    return () => document.documentElement.removeAttribute("data-installed-app");
  }, [standalone]);

  useEffect(() => {
    const visualViewport = window.visualViewport;
    if (!visualViewport) return;
    const viewport = visualViewport;

    const root = document.documentElement;
    const phone = matchMedia("(max-width: 767px) and (any-pointer: coarse)");
    let restingHeight = viewport.height;
    let previousWidth = viewport.width;
    let frame = 0;

    function update() {
      frame = 0;
      const { height, width, scale } = viewport;
      const editing = document.activeElement?.matches(TEXT_ENTRY);
      const zoomed = Math.abs(scale - 1) > 0.05;
      if (!zoomed) {
        if (Math.abs(width - previousWidth) > 40) restingHeight = height;
        if (!editing) restingHeight = height;
        previousWidth = width;
      }
      const keyboard = phone.matches && editing && !zoomed &&
        Math.max(window.innerHeight, restingHeight) - height > 120;
      root.toggleAttribute("data-phone-keyboard", Boolean(keyboard));
      if (keyboard) root.style.setProperty("--phone-visible-height", `${height}px`);
      else root.style.removeProperty("--phone-visible-height");
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    viewport.addEventListener("resize", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", schedule);
    phone.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", schedule);
      phone.removeEventListener("change", schedule);
      root.removeAttribute("data-phone-keyboard");
      root.style.removeProperty("--phone-visible-height");
    };
  }, []);

  return null;
}
