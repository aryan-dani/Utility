/** True while an IME is composing (Windows keyCode 229 included). */
export function isImeKey(event: {
  isComposing?: boolean;
  keyCode?: number;
}): boolean {
  return Boolean(event.isComposing || event.keyCode === 229);
}

/** Do not start a video search fetch from a composition key. */
export function shouldScheduleVideoSearch(event: {
  isComposing?: boolean;
  keyCode?: number;
}): boolean {
  return !isImeKey(event);
}
