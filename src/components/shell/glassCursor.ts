const TARGET = "[data-glass-cursor]";
const NATIVE = "input, textarea, select, [contenteditable]:not([contenteditable=false]), iframe, video, canvas, .pdf-scroll, dialog[open], [data-glass-cursor-native]";
const INTERACTIVE = "a[href], button, summary, [role=button], [role=link], [role=radio], [role=tab]";
const RIM_INSET = 3;

type Frame = {
  left: number;
  top: number;
  width: number;
  height: number;
  radii: number[];
};

export function glassCursorTarget(hit: Element): HTMLElement | null {
  const target = hit.closest(TARGET);
  if (!(target instanceof HTMLElement) || hit.closest(INTERACTIVE) !== target) return null;
  if (target.closest(":disabled, [aria-disabled=true], [inert]")) return null;
  return target;
}

export function usesNativeCursor(hit: Element) {
  if (document.fullscreenElement || hit.closest(`${NATIVE}, :disabled, [aria-disabled=true], [inert]`)) return true;
  const control = hit.closest(INTERACTIVE);
  if (control && !control.matches(TARGET)) return true;
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed && selection.containsNode(hit, true)) return true;
  // Our own cursor rule can be inherited while the pointer moves between children.
  const { cursor, userSelect } = getComputedStyle(hit);
  if (userSelect !== "none" && !control) {
    const hasText = Array.from(hit.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    if (hasText || hit.closest("p,h1,h2,h3,h4,h5,h6,label,pre,code,dt,dd,td,th")) return true;
  }
  return cursor !== "auto" && cursor !== "default" && cursor !== "pointer" &&
    !(cursor === "none" && hit.closest("[data-glass-pointer-hidden]"));
}

function targetFrame(target: HTMLElement, rect: DOMRect): Frame {
  const style = getComputedStyle(target);
  const corners = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius];
  const radii = corners.flatMap((corner) => {
    const [horizontal, vertical = horizontal] = corner.split(" ");
    const toPixels = (value: string, size: number) =>
      (parseFloat(value) || 0) * (value.endsWith("%") ? size / 100 : 1);
    return [toPixels(horizontal, rect.width) + RIM_INSET, toPixels(vertical, rect.height) + RIM_INSET];
  });
  return {
    left: rect.left - RIM_INSET,
    top: rect.top - RIM_INSET,
    width: rect.width + RIM_INSET * 2,
    height: rect.height + RIM_INSET * 2,
    radii,
  };
}

function clippingInsets(target: HTMLElement) {
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  let top = 0;
  let left = 0;
  let bottom = viewportHeight;
  let right = viewportWidth;
  for (let ancestor = target.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(ancestor);
    if (overflowX === "visible" && overflowY === "visible") continue;
    const rect = ancestor.getBoundingClientRect();
    if (overflowX !== "visible") {
      left = Math.max(left, rect.left + ancestor.clientLeft);
      right = Math.min(right, rect.left + ancestor.clientLeft + ancestor.clientWidth);
    }
    if (overflowY !== "visible") {
      top = Math.max(top, rect.top + ancestor.clientTop);
      bottom = Math.min(bottom, rect.top + ancestor.clientTop + ancestor.clientHeight);
    }
  }
  return `inset(${top}px ${viewportWidth - right}px ${viewportHeight - bottom}px ${left}px)`;
}

export function createGlassCursor(layer: HTMLDivElement, shape: HTMLDivElement, invalidate: () => void) {
  let hiddenOn: Element | null = null;
  let snappedTo: HTMLElement | null = null;
  let frame: Frame | null = null;
  let rimOpacity = 0;
  const resize = new ResizeObserver(invalidate);

  function setTarget(target: HTMLElement | null) {
    if (target === snappedTo) return;
    snappedTo?.removeAttribute("data-glass-cursor-active");
    resize.disconnect();
    snappedTo = target;
    if (target) {
      target.setAttribute("data-glass-cursor-active", "");
      resize.observe(target);
    }
  }

  function clear() {
    hiddenOn?.removeAttribute("data-glass-pointer-hidden");
    hiddenOn = null;
    setTarget(null);
    delete layer.dataset.state;
    frame = null;
    rimOpacity = 0;
  }

  function draw(hit: Element | null, x: number, y: number, elapsed: number) {
    if (!hit || usesNativeCursor(hit)) {
      clear();
      return false;
    }

    const target = glassCursorTarget(hit);
    const rect = target?.getBoundingClientRect();
    const snapped = target && rect?.width && rect.height ? target : null;
    setTarget(snapped);
    if (hiddenOn !== hit) {
      hiddenOn?.removeAttribute("data-glass-pointer-hidden");
      hit.setAttribute("data-glass-pointer-hidden", "");
      hiddenOn = hit;
    }
    const dot = { left: x - 3, top: y - 3, width: 6, height: 6, radii: Array<number>(8).fill(3) };
    const destination = snapped && rect ? targetFrame(snapped, rect) : dot;
    const alpha = snapped ? 1 : 0;
    let moving = false;
    function ease(current: number, next: number, threshold = 0.2) {
      if (Math.abs(current - next) <= threshold) return next;
      moving = true;
      return next + (current - next) * Math.exp(-elapsed / 26);
    }

    frame = frame && (snapped || rimOpacity > 0)
      ? {
          left: ease(frame.left, destination.left),
          top: ease(frame.top, destination.top),
          width: ease(frame.width, destination.width),
          height: ease(frame.height, destination.height),
          radii: frame.radii.map((value, index) => ease(value, destination.radii[index])),
        }
      : dot;
    rimOpacity = ease(rimOpacity, alpha, 0.01);
    layer.dataset.state = snapped ? "snapped" : "dot";
    layer.style.clipPath = snapped ? clippingInsets(snapped) : "";
    shape.style.transform = `translate3d(${frame.left}px, ${frame.top}px, 0)`;
    shape.style.width = `${frame.width}px`;
    shape.style.height = `${frame.height}px`;
    const cornerPixels = frame.radii.map((radius) => `${radius}px`);
    const horizontal = cornerPixels.filter((_, index) => index % 2 === 0);
    const vertical = cornerPixels.filter((_, index) => index % 2 === 1);
    shape.style.borderRadius = `${horizontal.join(" ")} / ${vertical.join(" ")}`;
    shape.style.setProperty("--cursor-rim-opacity", String(rimOpacity));
    shape.style.setProperty("--cursor-light-x", `${x - frame.left}px`);
    shape.style.setProperty("--cursor-light-y", `${y - frame.top}px`);
    return moving;
  }

  return { clear, draw };
}
