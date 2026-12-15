"use client";

import { useEffect, useRef } from "react";

export function GlassLighting() {
  const backdropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = backdropRef.current;
    if (!element || !("registerProperty" in CSS)) return;
    const backdrop = element;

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

    function draw() {
      frame = 0;
      const nextHit = active ? document.elementFromPoint(targetX, targetY) : null;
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

      if (moving) queue();
    }

    function queue() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function onPointerMove(event: PointerEvent) {
      if (!hover.matches || reduce.matches || event.pointerType !== "mouse") return;
      targetX = event.clientX;
      targetY = event.clientY;
      if (!active && ambient === 0) {
        x = targetX;
        y = targetY;
      }
      active = true;
      queue();
    }

    function leave() {
      if (!active) return;
      active = false;
      queue();
    }

    function onPointerOut(event: PointerEvent) {
      if (!event.relatedTarget && event.pointerType === "mouse") leave();
    }

    function onScroll() {
      if (active) queue();
    }

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      active = false;
      ambient = 0;
      hit = null;
      surfaces.clear();
      for (const surface of reflections.keys()) clear(surface);
      reflections.clear();
      clear(backdrop);
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("blur", leave);
    hover.addEventListener("change", reset);
    reduce.addEventListener("change", reset);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("blur", leave);
      hover.removeEventListener("change", reset);
      reduce.removeEventListener("change", reset);
      reset();
    };
  }, []);

  return <div ref={backdropRef} className="glass-backdrop" aria-hidden="true" />;
}
