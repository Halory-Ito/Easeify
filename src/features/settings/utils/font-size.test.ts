import { describe, expect, it } from "vite-plus/test";
import {
  clampUiFontSize,
  computeRootFontSizePx,
  DEFAULT_UI_FONT_SIZE,
  MAX_UI_FONT_SIZE,
  MIN_UI_FONT_SIZE,
} from "@/features/settings/utils/font-size";

describe("font-size", () => {
  it("clamps UI font sizes within allowed bounds", () => {
    expect(clampUiFontSize(8)).toBe(MIN_UI_FONT_SIZE);
    expect(clampUiFontSize(28)).toBe(MAX_UI_FONT_SIZE);
    expect(clampUiFontSize(Number.NaN)).toBe(DEFAULT_UI_FONT_SIZE);
    expect(clampUiFontSize(15.6)).toBe(16);
  });

  it("maps default 14px UI size to 16px root font-size and scales proportionally", () => {
    expect(computeRootFontSizePx(14)).toBe(16);
    expect(computeRootFontSizePx(12)).toBeCloseTo(13.714, 3);
    expect(computeRootFontSizePx(18)).toBeCloseTo(20.571, 3);
  });
});
