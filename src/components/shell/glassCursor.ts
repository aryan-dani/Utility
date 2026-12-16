const BUTTON_INPUT = "input:is([type=button], [type=submit], [type=reset], [type=checkbox], [type=radio], [type=file], [type=image])";
const NATIVE = `input:not(${BUTTON_INPUT}), textarea, select, [contenteditable]:not([contenteditable=false]), iframe, video, audio, canvas, .pdf-scroll, [data-glass-cursor-native]`;
const INTERACTIVE = `a[href], button, summary, ${BUTTON_INPUT}, [role=button], [role=link], [role=radio], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=switch], [role=checkbox], [data-glass-cursor], .cursor-pointer`;
const DISABLED = ":disabled, [aria-disabled=true], [inert]";
const DRAWN_CURSORS = new Set(["auto", "default", "pointer", "grab", "grabbing"]);
const RIM_INSET = 3;

type Frame = {
  left: number;
  top: number;
  width: number;
  height: number;
  radii: number[];
};

function resolvePointer(hit: Element, previousCursor: string | undefined) {
  if (hit.closest(`${NATIVE}, ${DISABLED}`)) return;
  const label = hit.closest("label");
  if (label?.control?.matches(DISABLED)) return;
  const control = hit.closest(INTERACTIVE) ??
    (label?.control?.matches(BUTTON_INPUT) ? label : null);
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed && selection.containsNode(hit, true)) return;
  const style = getComputedStyle(hit);
  // Keep the underlying affordance after our rule hides the system cursor.
  const cursor = style.cursor === "none" && previousCursor ? previousCursor : style.cursor;
  if (!DRAWN_CURSORS.has(cursor)) return;
  if (style.userSelect !== "none" && !control && cursor !== "pointer" && cursor !== "grab" && cursor !== "grabbing") {
    const hasText = Array.from(hit.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    if (hasText || hit.closest("p,h1,h2,h3,h4,h5,h6,label,pre,code,dt,dd,td,th,li,blockquote")) return;
  }
  return { control: control ?? (cursor === "pointer" ? hit : null), cursor };
}

function targetFrame(target: Element, rect: DOMRect): Frame {
  const style = getComputedStyle(target);
  const corners = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius];
  const fallbackCorner = Math.min(rect.height / 2, 10);
  const radii = corners.flatMap((corner) => {
    const [horizontal, vertical = horizontal] = corner.split(" ");
    const toPixels = (value: string, size: number) =>
      (parseFloat(value) || 0) * (value.endsWith("%") ? size / 100 : 1);
    const rx = toPixels(horizontal, rect.width);
    const ry = toPixels(vertical, rect.height);
    // Avoid sharp 0px wireframe boxes on unrounded inline links/tiles.
    return [
      (rx > 0 ? rx : fallbackCorner) + RIM_INSET,
      (ry > 0 ? ry : fallbackCorner) + RIM_INSET,
    ];
  });
  return {
    left: rect.left - RIM_INSET,
    top: rect.top - RIM_INSET,
    width: rect.width + RIM_INSET * 2,
    height: rect.height + RIM_INSET * 2,
    radii,
  };
}

function clippingInsets(target: Element) {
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
  let hiddenCursor: string | undefined;
  let snappedTo: Element | null = null;
  let frame: Frame | null = null;
  let rimOpacity = 0;
  const resize = new ResizeObserver(invalidate);

  function setTarget(target: Element | null) {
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
    hiddenCursor = undefined;
    setTarget(null);
    delete layer.dataset.state;
    frame = null;
    rimOpacity = 0;
  }

  function draw(hit: Element | null, x: number, y: number, elapsed: number, pressed: boolean) {
    if (hiddenOn !== hit) {
      hiddenOn?.removeAttribute("data-glass-pointer-hidden");
      hiddenOn = null;
      hiddenCursor = undefined;
    }
    const pointer = hit ? resolvePointer(hit, hiddenCursor) : undefined;
    if (!hit || !pointer) {
      clear();
      return false;
    }

    const fullscreen = document.fullscreenElement;
    const host = hit.closest("dialog:modal") ??
      (fullscreen && fullscreen !== document.documentElement ? fullscreen : document.body);
    if (layer.parentElement !== host) host.append(layer);

    const target = pointer.control;
    const rect = target?.getBoundingClientRect();
    const snapped = target && rect?.width && rect.height ? target : null;
    setTarget(snapped);
    hiddenCursor = pointer.cursor;
    if (hiddenOn !== hit) {
      hit.setAttribute("data-glass-pointer-hidden", "");
      hiddenOn = hit;
    }
    const radius = pressed ? 2 : 3;
    const dot = { left: x - radius, top: y - radius, width: radius * 2, height: radius * 2, radii: Array<number>(8).fill(radius) };
    const destination = snapped && rect ? targetFrame(snapped, rect) : dot;
    const alpha = snapped ? 1 : 0;
    let moving = false;
    function ease(current: number, next: number, threshold = 0.2) {
      if (Math.abs(current - next) <= threshold) return next;
      moving = true;
      return next + (current - next) * Math.exp(-elapsed / 26);
    }

    // Never shrink a huge card frame into a free dot or drag across distant targets.
    const jumpDistance = frame
      ? Math.hypot(frame.left - destination.left, frame.top - destination.top)
      : 0;
    if (!snapped) {
      frame = dot;
      rimOpacity = 0;
    } else if (!frame || rimOpacity === 0 || jumpDistance > 220) {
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
    layer.dataset.state = snapped ? "snapped" : "dot";
    layer.toggleAttribute("data-pressed", pressed);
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
