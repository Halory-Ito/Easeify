import type { ResolvedTheme } from "@/features/settings/hooks/use-theme";

export type AccentPresetId = "spotify" | "netease" | "ocean" | "violet" | "amber" | "rose" | "teal";

export interface AccentPreset {
  id: AccentPresetId;
  label: string;
  dark: string;
  light: string;
}

export interface AccentColorPreference {
  mode: "preset" | "custom";
  presetId: AccentPresetId;
  customHex: string;
}

export interface ResolvedAccentTokens {
  brand: string;
  brandBorder: string;
  onBrand: "#000000" | "#ffffff";
}

export interface HslColor {
  /** 0..360 */
  h: number;
  /** 0..100 */
  s: number;
  /** 0..100 */
  l: number;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "spotify", label: "默认绿", dark: "#1ed760", light: "#1db954" },
  { id: "netease", label: "网易红", dark: "#ff4d5a", light: "#e03131" },
  { id: "ocean", label: "晴空蓝", dark: "#38bdf8", light: "#0284c7" },
  { id: "violet", label: "紫罗兰", dark: "#a78bfa", light: "#7c3aed" },
  { id: "amber", label: "落日橙", dark: "#fb923c", light: "#ea580c" },
  { id: "rose", label: "樱花粉", dark: "#f472b6", light: "#db2777" },
  { id: "teal", label: "薄荷青", dark: "#2dd4bf", light: "#0d9488" },
];

export const DEFAULT_ACCENT_PREFERENCE: AccentColorPreference = {
  mode: "preset",
  presetId: "spotify",
  customHex: "#38bdf8",
};

export function normalizeHexColor(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split("")
      .map((ch) => ch + ch)
      .join("");
    return `#${expanded.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = normalizeHexColor(hex) ?? "#1ed760";
  const value = Number.parseInt(normalized.slice(1), 16);
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const toByte = (n: number) => clamp(n).toString(16).padStart(2, "0");
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function hexToHsl(hex: string): HslColor {
  const { r: r255, g: g255, b: b255 } = hexToRgb(hex);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r:
        h = ((g - b) / delta) % 6;
        break;
      case g:
        h = (b - r) / delta + 2;
        break;
      default:
        h = (r - g) / delta + 4;
        break;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex({ h, s, l }: HslColor): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * WCAG 2.1 relative luminance (0 = black, 1 = white).
 */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linearize = (channel: number) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/**
 * Picks `#000000` or `#ffffff` for crisp perceptual readability on top of the given brand hex.
 * Uses a 0.40 relative luminance threshold (aligned with APCA / Material / Spotify conventions)
 * so rich reds, blues, and purples stay white-on-color while bright greens/yellows/cyans use black.
 */
export function computeOnBrandColor(brandHex: string): "#000000" | "#ffffff" {
  const lum = getRelativeLuminance(brandHex);
  return lum >= 0.4 ? "#000000" : "#ffffff";
}

function deriveBorderHex(brandHex: string, resolvedTheme: ResolvedTheme): string {
  const hsl = hexToHsl(brandHex);
  const adjustedL = resolvedTheme === "dark" ? Math.max(12, hsl.l - 8) : Math.max(10, hsl.l - 10);
  return hslToHex({ ...hsl, l: adjustedL });
}

export function resolveAccentTokens(
  preference: AccentColorPreference,
  resolvedTheme: ResolvedTheme,
): ResolvedAccentTokens {
  let brand: string;

  if (preference.mode === "custom") {
    brand = normalizeHexColor(preference.customHex) ?? ACCENT_PRESETS[0][resolvedTheme];
  } else {
    const preset =
      ACCENT_PRESETS.find((item) => item.id === preference.presetId) ?? ACCENT_PRESETS[0];
    brand = preset[resolvedTheme];
  }

  return {
    brand,
    brandBorder: deriveBorderHex(brand, resolvedTheme),
    onBrand: computeOnBrandColor(brand),
  };
}
