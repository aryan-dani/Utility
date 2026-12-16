const BUTTON_INPUT = "input:is([type=button], [type=submit], [type=reset], [type=checkbox], [type=radio], [type=file], [type=image], [type=range])";
const TEXT_CONTROL = `input:not([type=button], [type=submit], [type=reset], [type=checkbox], [type=radio], [type=file], [type=image], [type=range]), textarea, [contenteditable]:not([contenteditable=false]), .pdf-text-layer span`;
const INTERACTIVE = `a[href], button, summary, label[for], ${BUTTON_INPUT}, select, [role=button], [role=link], [role=radio], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=switch], [role=checkbox], [data-glass-cursor], .cursor-pointer, .cursor-grab, .cursor-grabbing, .cursor-zoom-in, .cursor-zoom-out`;
const NO_SNAP = "[data-glass-cursor-no-snap], .file-entry-open, .file-entry, summary, .cursor-grab, .cursor-grabbing, .cursor-zoom-in, .cursor-zoom-out";
const DISABLED = ":disabled, [aria-disabled=true], [inert]";
const RIM_INSET = 3;
const POINT_SIZE = 6;
const POINTER_SIZE = 10;
const TEXT_WIDTH = 10;
const TEXT_HEIGHT = 20;

type CursorState = "dot" | "pointer" | "text" | "snapped";

type PointerIntent = {
  state: CursorState;
  control: Element | null;
  disabled: boolean;
};

type Frame = {
  left: number;
  top: number;
  width: number;
  height: number;
  radii: number[];
};

function hasTextAtPoint(hit: Element, x: number, y: number): boolean {
  let hasDirectText = false;
  for (let child = hit.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === Node.TEXT_NODE && child.nodeValue?.trim()) {
      hasDirectText = true;
      break;
    }
  }
  if (!hasDirectText) return false;
  const doc = hit.ownerDocument as Document & {
    caretPositionFromPoint?: (px: number, py: number) => { offsetNode: Node } | null;
  };
  let node: Node | null = null;
  if (typeof doc.caretPositionFromPoint === "function") {
    node = doc.caretPositionFromPoint(x, y)?.offsetNode ?? null;
  } else if (typeof doc.caretRangeFromPoint === "function") {
    node = doc.caretRangeFromPoint(x, y)?.startContainer ?? null;
  }
  if (!node || node.nodeType !== Node.TEXT_NODE || !node.nodeValue?.trim()) return false;
  if (!hit.contains(node)) return false;
  const range = doc.createRange();
  range.selectNodeContents(node);
  const rects = range.getClientRects();
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i];
    if (r.width <= 0 || r.height <= 0) continue;
    if (x >= r.left - 3 && x <= r.right + 3 && y >= r.top - 3 && y <= r.bottom + 3) {
      return true;
    }
  }
  return false;
}

function resolvePointer(hit: Element, x: number, y: number): PointerIntent | undefined {
  if (hit.closest("iframe")) return undefined;

  const label = hit.closest("label");
  const disabled = Boolean(
    hit.closest(DISABLED) || (label?.control && label.control.matches(DISABLED)),
  );
  const inTextControl = Boolean(hit.closest(TEXT_CONTROL));
  if (inTextControl) {
    return { state: "text", control: null, disabled };
  }
  if (disabled) {
    return { state: "pointer", control: null, disabled: true };
  }

  const selection = window.getSelection();
  if (selection && !selection.isCollapsed && selection.containsNode(hit, true)) {
    return { state: "text", control: null, disabled: false };
  }

  const control =
    hit.closest(INTERACTIVE) ??
    (label?.control?.matches(BUTTON_INPUT) ? label : null);

  if (control) {
    const inlineAnchor =
      control.tagName === "A" &&
      !control.hasAttribute("data-glass-cursor") &&
      getComputedStyle(control).display === "inline";
    if (control.matches(NO_SNAP) || inlineAnchor) {
      return { state: "pointer", control: null, disabled: false };
    }
    return { state: "snapped", control, disabled: false };
  }

  const inlineCursor = (hit as HTMLElement).style?.cursor;
  if (inlineCursor === "text" || inlineCursor === "vertical-text") {
    return { state: "text", control: null, disabled: false };
  }
  if (
    inlineCursor === "pointer" ||
    inlineCursor === "grab" ||
    inlineCursor === "grabbing" ||
    inlineCursor === "zoom-in" ||
    inlineCursor === "zoom-out"
  ) {
    return { state: "pointer", control: null, disabled: false };
  }

  const style = getComputedStyle(hit);
  if (style.userSelect !== "none" && hasTextAtPoint(hit, x, y)) {
    return { state: "text", control: null, disabled: false };
  }

  return { state: "dot", control: null, disabled: false };
}

function parseCornerValue(raw: string, basis: number): number {
  if (!raw) return 0;
  if (raw.endsWith("%")) {
    const pct = parseFloat(raw);
    return Number.isFinite(pct) ? Math.max(0, (pct / 100) * basis) : 0;
  }
  const px = parseFloat(raw);
  return Number.isFinite(px) ? Math.max(0, px) : 0;
}

function resolveCorners(target: Element, width: number, height: number): number[] {
  const style = getComputedStyle(target);
  const props = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ];
  const rawPairs = props.map((prop) => {
    const [h, v = h] = prop.split(" ");
    return [parseCornerValue(h, width), parseCornerValue(v, height)];
  });

  // Match CSS Backgrounds & Borders Level 3 proportional corner clamping.
  const topSum = rawPairs[0][0] + rawPairs[1][0];
  const bottomSum = rawPairs[3][0] + rawPairs[2][0];
  const leftSum = rawPairs[0][1] + rawPairs[3][1];
  const rightSum = rawPairs[1][1] + rawPairs[2][1];
  const scale = Math.min(
    1,
    topSum > width ? width / topSum : 1,
    bottomSum > width ? width / bottomSum : 1,
    leftSum > height ? height / leftSum : 1,
    rightSum > height ? height / rightSum : 1,
  );
  const zeroFallback = Math.min(width * 0.22, height * 0.22, 4);
  return rawPairs.flatMap(([rx, ry]) => {
    const cx = rx > 0 ? rx * scale : zeroFallback;
    const cy = ry > 0 ? ry * scale : zeroFallback;
    return [cx + RIM_INSET, cy + RIM_INSET];
  });
}

function clippingInsets(target: Element): string {
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  let top = 0;
  let left = 0;
  let bottom = viewportHeight;
  let right = viewportWidth;
  let cornerRadius = 0;
  for (let ancestor = target.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
    const style = getComputedStyle(ancestor);
    const { overflowX, overflowY } = style;
    if (overflowX === "visible" && overflowY === "visible") continue;
    const rect = ancestor.getBoundingClientRect();
    let clipped = false;
    if (overflowX !== "visible") {
      const nLeft = rect.left + ancestor.clientLeft;
      const nRight = nLeft + ancestor.clientWidth;
      if (nLeft > left) { left = nLeft; clipped = true; }
      if (nRight < right) { right = nRight; clipped = true; }
    }
    if (overflowY !== "visible") {
      const nTop = rect.top + ancestor.clientTop;
      const nBottom = nTop + ancestor.clientHeight;
      if (nTop > top) { top = nTop; clipped = true; }
      if (nBottom < bottom) { bottom = nBottom; clipped = true; }
    }
    if (clipped) {
      const r = parseCornerValue(style.borderTopLeftRadius, rect.width);
      if (r > cornerRadius && r < 200) cornerRadius = r;
    }
  }
  const base = `inset(${top.toFixed(1)}px ${(viewportWidth - right).toFixed(1)}px ${(viewportHeight - bottom).toFixed(1)}px ${left.toFixed(1)}px`;
  return cornerRadius > 0 ? `${base} round ${Math.min(cornerRadius, 32).toFixed(1)}px)` : `${base})`;
}

function pointFrame(state: CursorState, x: number, y: number): Frame {
  if (state === "text") {
    return {
      left: x - TEXT_WIDTH / 2,
      top: y - TEXT_HEIGHT / 2,
      width: TEXT_WIDTH,
      height: TEXT_HEIGHT,
      radii: Array<number>(8).fill(0),
    };
  }
  const size = state === "pointer" ? POINTER_SIZE : POINT_SIZE;
  const radius = size / 2;
  return {
    left: x - radius,
    top: y - radius,
    width: size,
    height: size,
    radii: Array<number>(8).fill(radius),
  };
}

export function createGlassCursor(layer: HTMLDivElement, shape: HTMLDivElement, invalidate: () => void) {
  let snappedTo: Element | null = null;
  let cachedRadii: number[] | null = null;
  let cachedClip = "";
  let geometryDirty = true;
  let frame: Frame | null = null;
  let rimOpacity = 0;

  function markDirty() {
    geometryDirty = true;
  }

  const resize = new ResizeObserver(() => {
    geometryDirty = true;
    invalidate();
  });

  const targetAttrs = new MutationObserver(() => {
    invalidate();
  });

  function setTarget(target: Element | null) {
    if (target === snappedTo) return;
    snappedTo?.removeAttribute("data-glass-cursor-active");
    resize.disconnect();
    targetAttrs.disconnect();
    snappedTo = target;
    cachedRadii = null;
    cachedClip = "";
    geometryDirty = true;
    if (target) {
      target.setAttribute("data-glass-cursor-active", "");
      resize.observe(target);
      targetAttrs.observe(target, {
        attributes: true,
        attributeFilter: ["disabled", "aria-disabled", "inert", "class"],
      });
    }
  }

  function clear() {
    setTarget(null);
    delete layer.dataset.state;
    layer.removeAttribute("data-disabled");
    layer.removeAttribute("data-pressed");
    layer.style.clipPath = "";
    frame = null;
    rimOpacity = 0;
  }

  function draw(hit: Element | null, x: number, y: number, elapsed: number, pressed: boolean) {
    const pointer = hit ? resolvePointer(hit, x, y) : undefined;
    if (!hit || !pointer) {
      clear();
      return false;
    }

    const fullscreen = document.fullscreenElement;
    const host =
      hit.closest("dialog:modal") ??
      (fullscreen && fullscreen !== document.documentElement ? fullscreen : document.body);
    if (layer.parentElement !== host) host.append(layer);

    const target = pointer.state === "snapped" ? pointer.control : null;
    const rect = target?.getBoundingClientRect();
    const snapped = target && rect && rect.width > 0 && rect.height > 0 ? target : null;
    const state: CursorState = snapped ? "snapped" : pointer.state === "snapped" ? "pointer" : pointer.state;
    const wasSnapped = snappedTo !== null;
    setTarget(snapped);

    let destination: Frame;
    if (snapped && rect) {
      if (!cachedRadii || geometryDirty) {
        cachedRadii = resolveCorners(snapped, rect.width, rect.height);
        cachedClip = clippingInsets(snapped);
        geometryDirty = false;
      }
      destination = {
        left: rect.left - RIM_INSET,
        top: rect.top - RIM_INSET,
        width: rect.width + RIM_INSET * 2,
        height: rect.height + RIM_INSET * 2,
        radii: cachedRadii,
      };
    } else {
      destination = pointFrame(state, x, y);
    }

    const alpha = snapped ? 1 : 0;
    let moving = false;
    function ease(current: number, next: number, threshold = 0.2) {
      if (Math.abs(current - next) <= threshold) return next;
      moving = true;
      return next + (current - next) * Math.exp(-elapsed / 18);
    }

    const jumpDistance = frame
      ? Math.hypot(frame.left - destination.left, frame.top - destination.top)
      : 0;
    if (!snapped) {
      frame = destination;
      rimOpacity = 0;
    } else if (!frame || !wasSnapped || jumpDistance > 180) {
      frame = destination;
      rimOpacity = ease(rimOpacity, alpha, 0.01);
    } else {
      frame = {
        left: ease(frame.left, destination.left),
        top: ease(frame.top, destination.top),
        width: ease(frame.width, destination.width),
        height: ease(frame.height, destination.height),
        radii: frame.radii.map((value, index) => ease(value, destination.radii[index])),
      };
      rimOpacity = ease(rimOpacity, alpha, 0.01);
    }

    layer.dataset.state = state;
    layer.toggleAttribute("data-pressed", pressed);
    layer.toggleAttribute("data-disabled", pointer.disabled);
    layer.style.clipPath = snapped ? cachedClip : "";
    shape.style.transform = `translate3d(${frame.left.toFixed(2)}px, ${frame.top.toFixed(2)}px, 0)`;
    shape.style.width = `${frame.width.toFixed(2)}px`;
    shape.style.height = `${frame.height.toFixed(2)}px`;
    if (snapped) {
      const cornerPixels = frame.radii.map((r) => `${r.toFixed(2)}px`);
      const horizontal = cornerPixels.filter((_, index) => index % 2 === 0);
      const vertical = cornerPixels.filter((_, index) => index % 2 === 1);
      shape.style.borderRadius = `${horizontal.join(" ")} / ${vertical.join(" ")}`;
      shape.style.setProperty("--cursor-light-x", `${(x - frame.left).toFixed(1)}px`);
      shape.style.setProperty("--cursor-light-y", `${(y - frame.top).toFixed(1)}px`);
    } else {
      shape.style.borderRadius = state === "text" ? "0px" : "50%";
    }
    shape.style.setProperty("--cursor-rim-opacity", rimOpacity.toFixed(3));
    return moving;
  }

  return { clear, draw, markDirty };
}
