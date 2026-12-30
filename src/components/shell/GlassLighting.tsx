"use client";

import { useEffect, useRef } from "react";
import { createGlassCursor } from "./glassCursor";

/** The reflection is a background gradient, so each step is a repaint. */
const LIGHT_STEP = 4;
/** Intensity is a custom property, which restyles the surface's whole subtree. */
const STRENGTH_STEPS = 4;
/** The soft lights repaint at 30 Hz; the cursor itself keeps the display rate. */
const LIGHT_INTERVAL = 30;
/** The halo sits under blurred chrome and is far too soft to show this step. */
const HALO_STEP = 8;
/** The innermost lit surface and its nearest lit parent. */
const LIT_LEVELS = 2;
/** Surfaces that can put a backdrop blur over the orbit. */
const COVERS_ORBIT = "dialog[open],[role=dialog],[role=menu],[role=listbox],.glass-popover,.os-toolbar";

type Reflection = { strength: number; rect: DOMRect | null; painted: string };

export function GlassLighting() {
  const backdropRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const backdrop = backdropRef.current;
    const halo = backdrop?.querySelector<HTMLElement>(".glass-halo");
    const orbit = backdrop?.querySelector<HTMLElement>(".glass-orbit");
    if (!halo || !orbit || !("registerProperty" in CSS)) return;
    // Own the overlay here so it can move into native dialog and fullscreen layers.
    const layer = document.createElement("div");
    const shape = document.createElement("div");
    const point = document.createElement("div");
    layer.className = "glass-cursor";
    layer.setAttribute("aria-hidden", "true");
    shape.className = "glass-cursor-shape";
    point.className = "glass-cursor-point";
    layer.append(shape, point);
    document.body.append(layer);

    const hover = matchMedia("(any-hover: hover) and (any-pointer: fine)");
    const reduce = matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)");
    const reflections = new Map<HTMLElement, Reflection>();
    let reactivity = new WeakMap<HTMLElement, { key: string; lit: boolean }>();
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
    let lastLight = 0;
    let scrollUntil = 0;
    let pressed = false;
    let hitDirty = true;
    let rectsDirty = true;
    let orbitCovered: boolean | null = null;
    let haloPainted = "";
    let orbitPainted = "";
    const cursor = createGlassCursor(layer, shape, point, invalidate);
    const layout = new MutationObserver(() => {
      orbitCovered = null;
      invalidate();
    });
    const theme = new MutationObserver(forgetReactivity);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    const sizes = new ResizeObserver(invalidate);

    function forgetReactivity() {
      reactivity = new WeakMap();
    }

    function syncCursorMode(forceOff = false) {
      const enabled = !forceOff && hover.matches && !reduce.matches;
      document.documentElement.toggleAttribute("data-glass-cursor-ready", enabled);
    }
    syncCursorMode();

    /** Whether the element is reactive and has a light layer to move. */
    function isLit(element: HTMLElement) {
      const key = `${element.getAttribute("class")}|${element.getAttribute("aria-pressed")}|${element.hasAttribute("data-glass-cursor-active")}`;
      const known = reactivity.get(element);
      if (known?.key === key) return known.lit;
      const style = getComputedStyle(element);
      const lit = style.getPropertyValue("--glass-reactive") === "1" && style.backgroundRepeat.startsWith("no-repeat");
      reactivity.set(element, { key, lit });
      return lit;
    }

    function collectSurfaces() {
      const next = new Set<HTMLElement>();
      for (let element = hit; element && element !== document.body && next.size < LIT_LEVELS; element = element.parentElement) {
        if (element instanceof HTMLElement && isLit(element)) next.add(element);
      }
      surfaces = next;
      for (const surface of next) {
        if (reflections.has(surface)) continue;
        reflections.set(surface, { strength: 0, rect: null, painted: "" });
        sizes.observe(surface);
      }
    }

    function drop(surface: HTMLElement) {
      surface.style.removeProperty("background-position");
      surface.style.removeProperty("--glass-intensity");
      sizes.unobserve(surface);
      reflections.delete(surface);
    }

    function paintBackdrop(halo: HTMLElement, orbit: HTMLElement) {
      const hx = Math.round(x / HALO_STEP) * HALO_STEP;
      const hy = Math.round(y / HALO_STEP) * HALO_STEP;
      const strength = ambient.toFixed(2);
      const haloNext = `${hx},${hy},${strength}`;
      if (haloNext !== haloPainted) {
        haloPainted = haloNext;
        halo.style.transform = `translate3d(${hx}px, ${hy}px, 0) translate(-50%, -50%)`;
        halo.style.opacity = strength;
      }
      orbitCovered ??= document.querySelector(COVERS_ORBIT) !== null;
      if (orbitCovered) return;
      const dx = Math.round((x / window.innerWidth - .5) * 28 * ambient);
      const dy = Math.round((y / window.innerHeight - .5) * 22 * ambient);
      const orbitNext = `translate3d(${dx}px, ${dy}px, 0)`;
      if (orbitNext !== orbitPainted) {
        orbitPainted = orbitNext;
        orbit.style.transform = orbitNext;
      }
    }

    function draw(timestamp: number) {
      frame = 0;
      const elapsed = lastFrame ? Math.min(32, Math.max(1, timestamp - lastFrame)) : 16;
      lastFrame = timestamp;
      const ease = (value: number, target: number) =>
        Math.abs(target - value) < 0.02 ? target : target + (value - target) * Math.exp(-elapsed / 62);
      const scrolling = timestamp < scrollUntil;
      // Easing frames reuse the last hit: nothing under the pointer has changed.
      const fresh = hitDirty || (hit !== null && !hit.isConnected);
      hitDirty = false;
      const previousHit = hit;
      if (fresh) hit = active ? document.elementFromPoint(targetX, targetY) : null;
      const cursorMoving = cursor.draw(hit, targetX, targetY, elapsed, pressed, scrolling, fresh);
      if (fresh) {
        // After the cursor, so the control it just snapped to counts as lit.
        collectSurfaces();
        if (hit !== previousHit) rectsDirty = true;
      }

      x = ease(x, targetX);
      y = ease(y, targetY);
      ambient = ease(ambient, active ? 1 : 0);
      let moving = x !== targetX || y !== targetY || ambient !== Number(active);

      // While scrolling the light rides with its surface; it settles afterwards.
      const measure = rectsDirty && !scrolling;
      if (measure) rectsDirty = false;
      // Read all panel geometry before writing styles so nested glass stays aligned.
      for (const [surface, light] of reflections) {
        if (surface.isConnected && (measure || !light.rect)) light.rect = surface.getBoundingClientRect();
        const target = Number(surfaces.has(surface) && surface.isConnected);
        light.strength = ease(light.strength, target);
        moving ||= light.strength !== target;
        if (light.strength === 0 || !surface.isConnected) drop(surface);
      }
      // A light that is still moving can wait a frame; a settled one paints now.
      const due = !moving || timestamp - lastLight >= LIGHT_INTERVAL;
      if (due) {
        lastLight = timestamp;
        paintBackdrop(halo!, orbit!);
      }
      for (const [surface, light] of reflections) {
        if (!due || !light.rect || (scrolling && light.painted)) continue;
        // Offsets from the centre, so one rule fits every size of light layer.
        const lightX = Math.round((x - light.rect.left - light.rect.width / 2) / LIGHT_STEP) * LIGHT_STEP;
        const lightY = Math.round((y - light.rect.top - light.rect.height / 2) / LIGHT_STEP) * LIGHT_STEP;
        const strength = String(Math.ceil(light.strength * STRENGTH_STEPS) / STRENGTH_STEPS);
        const next = `${lightX},${lightY},${strength}`;
        if (next === light.painted) continue;
        light.painted = next;
        surface.style.backgroundPosition = `calc(50% + ${lightX}px) calc(50% + ${lightY}px), 0 0, 0 0, 0 0`;
        if (surface.style.getPropertyValue("--glass-intensity") !== strength) {
          surface.style.setProperty("--glass-intensity", strength);
        }
      }

      if (moving || cursorMoving || (active && scrolling)) {
        queue();
      } else {
        lastFrame = 0;
      }
    }

    function queue() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function onPointerMove(event: PointerEvent) {
      if (!hover.matches || reduce.matches) return;
      if (event.pointerType !== "mouse") {
        syncCursorMode(true);
        leave();
        return;
      }
      syncCursorMode(false);
      targetX = event.clientX;
      targetY = event.clientY;
      pressed = (event.buttons & 1) === 1;
      hitDirty = true;
      if (!active && ambient === 0) {
        x = targetX;
        y = targetY;
      }
      if (!active) {
        active = true;
        rectsDirty = true;
        orbitCovered = null;
        layout.observe(document.body, {
          subtree: true, childList: true, attributes: true,
          attributeFilter: ["hidden", "open", "inert", "disabled", "aria-disabled", "aria-expanded"],
        });
      }
      queue();
    }

    function leave() {
      if (!active) return;
      active = false;
      hitDirty = true;
      layout.disconnect();
      lastFrame = 0;
      cursor.clear();
      queue();
    }

    function onScroll() {
      if (!active) return;
      scrollUntil = performance.now() + 110;
      invalidate();
    }

    function invalidate() {
      cursor.markDirty();
      hitDirty = true;
      rectsDirty = true;
      if (active) queue();
    }

    function onResize() {
      forgetReactivity();
      orbitCovered = null;
      invalidate();
    }

    function onVisibilityChange() {
      if (document.hidden) leave();
    }

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = 0;
      active = false;
      ambient = 0;
      hit = null;
      hitDirty = true;
      layout.disconnect();
      forgetReactivity();
      syncCursorMode();
      cursor.clear();
      surfaces.clear();
      for (const surface of Array.from(reflections.keys())) drop(surface);
      haloPainted = "";
      orbitPainted = "";
      halo!.style.transform = "";
      halo!.style.opacity = "";
      orbit!.style.transform = "";
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerover", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("pointerdown", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerMove, { passive: true });
    window.addEventListener("pointercancel", leave);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("blur", leave);
    document.addEventListener("fullscreenchange", invalidate);
    document.addEventListener("transitionend", invalidate, true);
    document.addEventListener("animationend", invalidate, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    hover.addEventListener("change", reset);
    reduce.addEventListener("change", reset);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerover", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("pointerdown", onPointerMove);
      window.removeEventListener("pointerup", onPointerMove);
      window.removeEventListener("pointercancel", leave);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("blur", leave);
      document.removeEventListener("fullscreenchange", invalidate);
      document.removeEventListener("transitionend", invalidate, true);
      document.removeEventListener("animationend", invalidate, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      hover.removeEventListener("change", reset);
      reduce.removeEventListener("change", reset);
      theme.disconnect();
      reset();
      sizes.disconnect();
      document.documentElement.removeAttribute("data-glass-cursor-ready");
      layer.remove();
    };
  }, []);

  return (
    <div ref={backdropRef} className="glass-backdrop" aria-hidden="true">
      <div className="glass-halo" />
      <div className="glass-orbit"><span /></div>
    </div>
  );
}
