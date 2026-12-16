"use client";

import { useEffect, useRef } from "react";
import { createGlassCursor } from "./glassCursor";

export function GlassLighting() {
  const backdropRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = backdropRef.current;
    if (!element || !("registerProperty" in CSS)) return;
    const backdrop = element;
    // Own the overlay here so it can move into native dialog and fullscreen layers.
    const layer = document.createElement("div");
    const shape = document.createElement("div");
    layer.className = "glass-cursor";
    layer.setAttribute("aria-hidden", "true");
    shape.className = "glass-cursor-shape";
    layer.append(shape);
    document.body.append(layer);

    const hover = matchMedia("(any-hover: hover) and (any-pointer: fine)");
    const reduce = matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)");
    const reflections = new Map<HTMLElement, number>();
    let surfaces = new Set<HTMLElement>();
    let hit: Element | null = null;
    let frame = 0;
    let active = false;
    let targetX = 0;
    let targetY = 0;
    let x = 0;
    let y = 0;
    let ambient = 0;
    let lastFrame = 0;
    let pressed = false;
    const cursor = createGlassCursor(layer, shape, onScroll);
    const changes = new MutationObserver(onScroll);

    const ease = (value: number, target: number) =>
      Math.abs(target - value) < 0.02 ? target : value + (target - value) * 0.24;

    function paint(element: HTMLElement, lightX: number, lightY: number, strength: number) {
      element.style.setProperty("--glass-x", `${lightX.toFixed(1)}px`);
      element.style.setProperty("--glass-y", `${lightY.toFixed(1)}px`);
      element.style.setProperty("--glass-intensity", strength.toFixed(3));
    }

    function clear(element: HTMLElement) {
      for (const property of ["--glass-x", "--glass-y", "--glass-intensity"]) {
        element.style.removeProperty(property);
      }
    }

    function draw(timestamp: number) {
      frame = 0;
      const elapsed = Math.min(32, Math.max(1, timestamp - lastFrame));
      lastFrame = timestamp;
      const nextHit = active ? document.elementFromPoint(targetX, targetY) : null;
      const cursorMoving = cursor.draw(nextHit, targetX, targetY, elapsed, pressed);
      if (nextHit !== hit) {
        hit = nextHit;
        surfaces = new Set();
        for (let element = hit; element && element !== document.body; element = element.parentElement) {
          if (element instanceof HTMLElement && getComputedStyle(element).getPropertyValue("--glass-reactive") === "1") {
            surfaces.add(element);
            if (!reflections.has(element)) reflections.set(element, 0);
          }
        }
      }

      x = ease(x, targetX);
      y = ease(y, targetY);
      ambient = ease(ambient, active ? 1 : 0);
      let moving = x !== targetX || y !== targetY || ambient !== Number(active);

      // Read all panel geometry before writing styles so nested glass stays aligned.
      const panels = [];
      for (const [surface, previous] of reflections) {
        const target = Number(surfaces.has(surface) && surface.isConnected);
        const strength = ease(previous, target);
        const rect = surface.getBoundingClientRect();
        panels.push({ surface, rect, strength });
        moving ||= strength !== target;
      }
      paint(backdrop, x, y, ambient);
      for (const { surface, rect, strength } of panels) {
        if (strength === 0 || !surface.isConnected) {
          clear(surface);
          reflections.delete(surface);
        } else {
          paint(surface, x - rect.left, y - rect.top, strength);
          reflections.set(surface, strength);
        }
      }

      if (moving || cursorMoving) queue();
    }

    function queue() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function onPointerMove(event: PointerEvent) {
      if (!hover.matches || reduce.matches) return;
      if (event.pointerType !== "mouse") {
        leave();
        return;
      }
      targetX = event.clientX;
      targetY = event.clientY;
      pressed = (event.buttons & 1) === 1;
      if (!active && ambient === 0) {
        x = targetX;
        y = targetY;
      }
      if (!active) {
        active = true;
        changes.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["disabled", "aria-disabled", "role", "href", "inert", "open", "hidden"],
        });
      }
      // Hide the system hand or grab cursor on entry, before the next paint.
      if (event.type !== "pointermove" || event.target !== hit) {
        cursor.draw(document.elementFromPoint(targetX, targetY), targetX, targetY, 16, pressed);
      }
      queue();
    }

    function leave() {
      if (!active) return;
      active = false;
      changes.disconnect();
      cursor.clear();
      queue();
    }

    function onPointerOut(event: PointerEvent) {
      if (!event.relatedTarget && event.pointerType === "mouse") leave();
    }

    function onScroll() {
      if (active) queue();
    }

    function onVisibilityChange() {
      if (document.hidden) leave();
    }

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      active = false;
      ambient = 0;
      hit = null;
      changes.disconnect();
      cursor.clear();
      surfaces.clear();
      for (const surface of reflections.keys()) clear(surface);
      reflections.clear();
      clear(backdrop);
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerover", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });
    window.addEventListener("pointerdown", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerMove, { passive: true });
    window.addEventListener("pointercancel", leave);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("blur", leave);
    window.addEventListener("keydown", leave);
    document.addEventListener("fullscreenchange", onScroll);
    document.addEventListener("visibilitychange", onVisibilityChange);
    hover.addEventListener("change", reset);
    reduce.addEventListener("change", reset);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerover", onPointerMove);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("pointerdown", onPointerMove);
      window.removeEventListener("pointerup", onPointerMove);
      window.removeEventListener("pointercancel", leave);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("blur", leave);
      window.removeEventListener("keydown", leave);
      document.removeEventListener("fullscreenchange", onScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      hover.removeEventListener("change", reset);
      reduce.removeEventListener("change", reset);
      reset();
      layer.remove();
    };
  }, []);

  return <div ref={backdropRef} className="glass-backdrop" aria-hidden="true" />;
}
