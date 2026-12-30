const BUTTON_INPUT = "input:is([type=button], [type=submit], [type=reset], [type=checkbox], [type=radio], [type=file], [type=image], [type=range])";
const TEXT_CONTROL = `input:not([type=button], [type=submit], [type=reset], [type=checkbox], [type=radio], [type=file], [type=image], [type=range]), textarea, [contenteditable]:not([contenteditable=false]), .pdf-text-layer span`;
const INTERACTIVE = `
  a[href], button, summary, label[for], ${BUTTON_INPUT}, select,
  [role=treeitem], [role=combobox], [role=slider], [role=button], [role=link],
  [role=radio], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio],
  [role=option], [role=switch], [role=checkbox], [data-glass-cursor], [data-glass-row],
  .cursor-pointer, [style*="cursor: pointer"]
`;
const DISABLED = ":disabled, [aria-disabled=true], [inert]";
const RIM_INSET = 6;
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
  const field = hit.closest(TEXT_CONTROL);
  if (field) {
    const control = !disabled && field.matches("input, textarea") ? field : null;
    return { state: "text", control, disabled };
  }
  if (disabled) {
    return { state: "pointer", control: null, disabled: true };
  }

  const selection = window.getSelection();
  if (selection && !selection.isCollapsed && selection.containsNode(hit, true)) {
    return { state: "text", control: null, disabled: false };
  }

  // A dismiss button spanning the whole viewport has no useful edge to trace.
  if (hit.closest("button.inset-0")) return { state: "dot", control: null, disabled: false };
  const control = hit.closest(INTERACTIVE) ??
    (label?.control?.matches(BUTTON_INPUT) ? label : null);

  if (control) {
    return { state: "snapped", control, disabled: false };
  }

  const inlineCursor = (hit as HTMLElement).style?.cursor;
  if (inlineCursor === "text" || inlineCursor === "vertical-text") {
    return { state: "text", control: null, disabled: false };
  }
  if (
    hit.closest(".cursor-grab, .cursor-grabbing, .cursor-zoom-in, .cursor-zoom-out") ||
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
  const zeroFallback = Math.min(width * 0.22, height * 0.22, 14);
  return rawPairs.flatMap(([rx, ry]) => {
    const cx = rx > 0 ? rx * scale : zeroFallback;
    const cy = ry > 0 ? ry * scale : zeroFallback;
    return [cx + RIM_INSET, cy + RIM_INSET];
  });
}

function clippingInsets(target: Element, bounds: DOMRect): string {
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
    // Allow the lens to wrap controls that sit flush against a card edge.
    if (overflowX === "visible" && overflowY === "visible") continue;
    const rect = ancestor.getBoundingClientRect();
    let clipped = false;
    if (overflowX !== "visible" && (bounds.left < rect.left || bounds.right > rect.right)) {
      const nLeft = rect.left + ancestor.clientLeft;
      const nRight = nLeft + ancestor.clientWidth;
      if (nLeft > left) { left = nLeft; clipped = true; }
      if (nRight < right) { right = nRight; clipped = true; }
    }
    if (overflowY !== "visible" && (bounds.top < rect.top || bounds.bottom > rect.bottom)) {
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

export function createGlassCursor(
  layer: HTMLDivElement,
  shape: HTMLDivElement,
  point: HTMLDivElement,
  invalidate: () => void,
) {
  let snappedTo: Element | null = null;
  let cachedRadii: number[] | null = null;
  let cachedClip = "";
  let geometryDirty = true;
  let frame: Frame | null = null;
  let rimOpacity = 0;
  let velocity: Frame;
  let gapTime = 0;
  let lastRect: DOMRect | undefined;
  let intentHit: Element | null = null;
  let intent: PointerIntent | undefined;
  const written = new Map<string, string>();

  /** Skips unchanged values, which would otherwise invalidate style every frame. */
  function write(element: HTMLElement, property: string, value: string) {
    const key = `${element.className} ${property}`;
    if (written.get(key) === value) return;
    written.set(key, value);
    element.style.setProperty(property, value);
  }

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
    write(layer, "clip-path", "");
    intentHit = null;
    intent = undefined;
    frame = null;
    gapTime = 0;
    lastRect = undefined;
    rimOpacity = 0;
  }

  function draw(hit: Element | null, x: number, y: number, elapsed: number, pressed: boolean, scrolling: boolean, fresh: boolean) {
    if (fresh || hit !== intentHit) {
      intentHit = hit;
      intent = hit ? resolvePointer(hit, x, y) : undefined;
    }
    const pointer = intent;
    if (!hit || !pointer) {
      clear();
      return false;
    }

    const fullscreen = document.fullscreenElement;
    const host = hit.closest("dialog:modal") ??
      (fullscreen && fullscreen !== document.documentElement ? fullscreen : document.body);
    if (layer.parentElement !== host) {
      host.append(layer);
      clear();
      intentHit = hit;
      intent = pointer;
    }
    // A frosted native dialog creates its own containing block for fixed elements.
    const origin = host === document.body ? null : layer.getBoundingClientRect();

    const target = pointer.control;
    const rect = target?.getBoundingClientRect();
    const snapped = target && rect?.width && rect.height ? target : null;
    const state = pointer.state === "snapped" && !snapped ? "pointer" : pointer.state;
    const dot = pointFrame(state, x, y);
    const overGap = state === "dot" && snappedTo?.isConnected && !pressed;
    gapTime = overGap ? gapTime + elapsed : 0;
    // Give the next row at least two painted frames to arrive even on slow displays.
    // Do not shorten this window when the last scroll event expires.
    if (overGap && gapTime < 96 && lastRect &&
        x >= lastRect.left - 12 && x <= lastRect.right + 12 &&
        y >= lastRect.top - 12 && y <= lastRect.bottom + 12) {
      return true;
    }
    const tracking = snapped === snappedTo;
    setTarget(snapped);
    let destination = dot;
    if (snapped && rect) {
      if (!cachedRadii || geometryDirty) {
        cachedRadii = resolveCorners(snapped, rect.width, rect.height);
        cachedClip = clippingInsets(snapped, rect);
        geometryDirty = false;
      }
      // A little give in the glass without moving the clickable element.
      const pullX = Math.max(-1, Math.min(1, (x - rect.left) * 2 / rect.width - 1));
      const pullY = Math.max(-1, Math.min(1, (y - rect.top) * 2 / rect.height - 1));
      const inset = pressed ? 3 : RIM_INSET;
      destination = {
        left: rect.left - inset + pullX * 2.8,
        top: rect.top - inset + pullY * 2,
        width: rect.width + inset * 2,
        height: rect.height + inset * 2,
        radii: cachedRadii,
      };
    }
    if (tracking && lastRect && rect && frame && scrolling) {
      // Carry a settled rim with its row instead of trailing the scroll position.
      frame.left += rect.left - lastRect.left;
      frame.top += rect.top - lastRect.top;
    }
    lastRect = rect;

    // Integrate a critically damped spring at the display's actual frame interval.
    // Carry velocity through target changes, even during a scroll reversal.
    let moving = false;
    const speed = scrolling ? .054 : .039;
    const decay = Math.exp(-speed * elapsed);
    function spring(value: number, goal: number, rate: number): [number, number] {
      const distance = value - goal;
      const impulse = rate + speed * distance;
      const offset = (distance + impulse * elapsed) * decay;
      if (Math.abs(offset) < .04 || offset * distance <= 0) return [goal, 0];
      moving = true;
      return [goal + offset, (rate - speed * impulse * elapsed) * decay];
    }

    if (!frame || (!snapped && !rimOpacity)) {
      frame = dot;
      velocity = { left: 0, top: 0, width: 0, height: 0, radii: Array<number>(8).fill(0) };
    }
    for (const key of ["left", "top", "width", "height"] as const) {
      [frame[key], velocity[key]] = spring(frame[key], destination[key], velocity[key]);
    }
    for (let i = 0; i < frame.radii.length; i++) {
      [frame.radii[i], velocity.radii[i]] = spring(frame.radii[i], destination.radii[i], velocity.radii[i]);
    }

    const goal = snapped ? 1 : 0;
    rimOpacity = goal + (rimOpacity - goal) * Math.exp(-elapsed / 42);
    if (Math.abs(goal - rimOpacity) < .01) rimOpacity = goal;
    else moving = true;

    if (layer.dataset.state !== state) layer.dataset.state = state;
    layer.toggleAttribute("data-pressed", pressed);
    layer.toggleAttribute("data-disabled", pointer.disabled);
    write(layer, "clip-path", snapped && !origin ? cachedClip : "");
    write(layer, "--cursor-rim-opacity", rimOpacity.toFixed(3));
    write(point, "transform", `translate3d(${x - (origin?.left ?? 0)}px, ${y - (origin?.top ?? 0)}px, 0)`);
    write(shape, "width", `${frame.width.toFixed(2)}px`);
    write(shape, "height", `${frame.height.toFixed(2)}px`);
    const corners = frame.radii.map(r => r.toFixed(2) + "px");
    const horizontal = corners.filter((_, i) => i % 2 === 0);
    const vertical = corners.filter((_, i) => i % 2 === 1);
    write(shape, "border-radius", horizontal.join(" ") + " / " + vertical.join(" "));
    // An invisible rim has nothing to position or light.
    if (rimOpacity > 0) {
      const left = frame.left - (origin?.left ?? 0);
      const top = frame.top - (origin?.top ?? 0);
      write(shape, "transform", `translate3d(${left.toFixed(2)}px, ${top.toFixed(2)}px, 0)`);
      write(shape, "--cursor-light-x", `${Math.round((x - frame.left) / 4) * 4}px`);
      write(shape, "--cursor-light-y", `${Math.round((y - frame.top) / 4) * 4}px`);
    }
    return moving;
  }

  return { clear, draw, markDirty };
}
