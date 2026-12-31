import { describe, expect, it } from "vite-plus/test";
import {
  clampSplashDuration,
  DEFAULT_SPLASH_SETTINGS,
  detectSplashMediaKind,
  formatSplashDuration,
  parseSplashSettings,
  shouldShowSplashOnBoot,
  SPLASH_BOOT_SCRIPT,
  SPLASH_DEFAULT_DURATION_SEC,
  SPLASH_MAX_DURATION_SEC,
  SPLASH_MIN_DURATION_SEC,
  SPLASH_PENDING_ATTR,
  SPLASH_STORAGE_KEY,
} from "@/features/settings/utils/splash-screen";

describe("splash-screen utils", () => {
  it("clamps and snaps splash duration to 0.5s increments", () => {
    expect(clampSplashDuration(0.1)).toBe(SPLASH_MIN_DURATION_SEC);
    expect(clampSplashDuration(2.74)).toBe(2.5);
    expect(clampSplashDuration(2.76)).toBe(3);
    expect(clampSplashDuration(99)).toBe(SPLASH_MAX_DURATION_SEC);
    expect(clampSplashDuration(Number.NaN)).toBe(SPLASH_DEFAULT_DURATION_SEC);
  });

  it("detects supported image and video media kinds by MIME type or extension", () => {
    expect(detectSplashMediaKind({ type: "image/png", name: "cover.png" })).toBe("image");
    expect(detectSplashMediaKind({ type: "video/mp4", name: "intro.mp4" })).toBe("video");
    expect(detectSplashMediaKind({ type: "", name: "banner.WEBP" })).toBe("image");
    expect(detectSplashMediaKind({ type: "", name: "clip.webm" })).toBe("video");
    expect(detectSplashMediaKind({ type: "audio/mpeg", name: "song.mp3" })).toBeNull();
  });

  it("parses stored splash settings safely and disables when no media is set", () => {
    expect(parseSplashSettings(null)).toEqual(DEFAULT_SPLASH_SETTINGS);
    expect(parseSplashSettings("not-json")).toEqual(DEFAULT_SPLASH_SETTINGS);
    expect(parseSplashSettings(JSON.stringify({ enabled: true, durationSec: 4 }))).toEqual({
      enabled: false,
      mediaKind: null,
      fileName: "",
      durationSec: 4,
    });
    expect(
      parseSplashSettings(
        JSON.stringify({
          enabled: true,
          mediaKind: "video",
          fileName: "intro.mp4",
          durationSec: 3.5,
        }),
      ),
    ).toEqual({
      enabled: true,
      mediaKind: "video",
      fileName: "intro.mp4",
      durationSec: 3.5,
    });
  });

  it("formats splash duration cleanly", () => {
    expect(formatSplashDuration(2.5)).toBe("2.5 秒");
    expect(formatSplashDuration(3)).toBe("3 秒");
  });

  it("detects whether boot curtain should be enabled from stored splash settings", () => {
    expect(shouldShowSplashOnBoot(null)).toBe(false);
    expect(shouldShowSplashOnBoot(JSON.stringify({ enabled: false, mediaKind: "image" }))).toBe(
      false,
    );
    expect(shouldShowSplashOnBoot(JSON.stringify({ enabled: true, mediaKind: null }))).toBe(false);
    expect(shouldShowSplashOnBoot(JSON.stringify({ enabled: true, mediaKind: "image" }))).toBe(
      true,
    );
    expect(shouldShowSplashOnBoot(JSON.stringify({ enabled: true, mediaKind: "video" }))).toBe(
      true,
    );
    expect(SPLASH_BOOT_SCRIPT).toContain(SPLASH_STORAGE_KEY);
    expect(SPLASH_BOOT_SCRIPT).toContain(SPLASH_PENDING_ATTR);
  });
});
