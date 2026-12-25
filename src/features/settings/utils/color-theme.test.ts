import { describe, expect, it } from "vite-plus/test";
import {
  computeOnBrandColor,
  DEFAULT_ACCENT_PREFERENCE,
  hexToHsl,
  hslToHex,
  normalizeHexColor,
  resolveAccentTokens,
} from "@/features/settings/utils/color-theme";

describe("color-theme", () => {
  it("normalizes 3-digit and 6-digit hex inputs", () => {
    expect(normalizeHexColor("#ABC")).toBe("#aabbcc");
    expect(normalizeHexColor("1ED760")).toBe("#1ed760");
    expect(normalizeHexColor("not-a-color")).toBeNull();
  });

  it("round-trips hex <-> hsl conversions accurately", () => {
    const original = "#38bdf8";
    const hsl = hexToHsl(original);
    const roundTripped = hslToHex(hsl);
    expect(normalizeHexColor(roundTripped)).not.toBeNull();
    expect(hsl.h).toBeGreaterThanOrEqual(195);
    expect(hsl.h).toBeLessThanOrEqual(202);
  });

  it("computes legible foreground contrast colors for light and dark brand colors", () => {
    expect(computeOnBrandColor("#1ed760")).toBe("#000000");
    expect(computeOnBrandColor("#facc15")).toBe("#000000");
    expect(computeOnBrandColor("#7c3aed")).toBe("#ffffff");
    expect(computeOnBrandColor("#e03131")).toBe("#ffffff");
  });

  it("resolves theme-aware preset and custom accent tokens", () => {
    const darkDefault = resolveAccentTokens(DEFAULT_ACCENT_PREFERENCE, "dark");
    expect(darkDefault.brand).toBe("#1ed760");
    expect(darkDefault.onBrand).toBe("#000000");

    const lightOcean = resolveAccentTokens(
      { mode: "preset", presetId: "ocean", customHex: "#38bdf8" },
      "light",
    );
    expect(lightOcean.brand).toBe("#0284c7");
    expect(lightOcean.onBrand).toBe("#ffffff");

    const custom = resolveAccentTokens(
      { mode: "custom", presetId: "spotify", customHex: "#ff0" },
      "dark",
    );
    expect(custom.brand).toBe("#ffff00");
    expect(custom.onBrand).toBe("#000000");
  });
});
