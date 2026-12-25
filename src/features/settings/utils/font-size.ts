export const MIN_UI_FONT_SIZE = 12;
export const MAX_UI_FONT_SIZE = 18;
export const DEFAULT_UI_FONT_SIZE = 14;
export const UI_FONT_SIZE_STEP = 1;
export const FONT_SIZE_DEBOUNCE_MS = 220;

export function clampUiFontSize(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_UI_FONT_SIZE;
  const rounded = Math.round(value);
  return Math.max(MIN_UI_FONT_SIZE, Math.min(MAX_UI_FONT_SIZE, rounded));
}

/**
 * Converts the user-facing UI body font size (default 14px) into the corresponding
 * `<html>` root font-size (default 16px) so all `rem` typography scales proportionally.
 */
export function computeRootFontSizePx(uiFontSizePx: number): number {
  const clamped = clampUiFontSize(uiFontSizePx);
  return Number(((clamped / DEFAULT_UI_FONT_SIZE) * 16).toFixed(3));
}
