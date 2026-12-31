import { describe, expect, it } from "vite-plus/test";
import {
  buildDesktopLyricsSnapshot,
  clampDesktopLyricsFontSize,
  DEFAULT_DESKTOP_LYRICS_SETTINGS,
  DESKTOP_LYRICS_MAX_FONT_SIZE,
  DESKTOP_LYRICS_MIN_FONT_SIZE,
  parseDesktopLyricsSettings,
} from "@/features/player/utils/desktop-lyrics";
import { parseLayers } from "@/features/player/utils/lyric-layers";
import { parseYrc } from "@/features/player/utils/yrc-parser";

describe("desktop-lyrics utils", () => {
  it("parses and clamps persisted desktop lyrics settings safely", () => {
    expect(parseDesktopLyricsSettings(null)).toEqual(DEFAULT_DESKTOP_LYRICS_SETTINGS);
    expect(parseDesktopLyricsSettings("broken")).toEqual(DEFAULT_DESKTOP_LYRICS_SETTINGS);

    const parsed = parseDesktopLyricsSettings(
      JSON.stringify({
        layout: "dual",
        align: "left",
        fontSize: 99,
        karaoke: false,
        locked: true,
        bounds: { x: 100.4, y: 200.6, width: 640, height: 140 },
      }),
    );

    expect(parsed).toEqual({
      layout: "dual",
      align: "left",
      fontSize: DESKTOP_LYRICS_MAX_FONT_SIZE,
      karaoke: false,
      locked: true,
      bounds: { x: 100, y: 201, width: 640, height: 140 },
    });

    expect(clampDesktopLyricsFontSize(8)).toBe(DESKTOP_LYRICS_MIN_FONT_SIZE);
    expect(
      parseDesktopLyricsSettings(JSON.stringify({ bounds: { x: 0, y: 0, width: 50, height: 20 } }))
        .bounds,
    ).toBeNull();
  });

  it("builds translation, romanization, dual-alternate, and single snapshots from synced lyrics", () => {
    const layersData = parseLayers(
      "[00:10.00]夜の向日葵が静かに揺れている\n[00:16.00]いつかの約束をそっと照らすように",
      "[00:10.00]夜色中的向日葵正静静摇曳\n[00:16.00]仿佛轻柔照亮曾经的约定",
      "[00:10.00]yoru no himawari ga shizuka ni yurete iru",
    );
    const track = { id: "t-1", title: "夜の向日葵", artists: ["松本文紀"] };

    const transSnap = buildDesktopLyricsSnapshot({
      track,
      isPlaying: true,
      currentTimeSec: 11,
      layersData,
      yrcLyrics: { lines: [] },
      layout: "trans",
      sentAtMs: 1000,
    });
    expect(transSnap.mainText).toBe("夜の向日葵が静かに揺れている");
    expect(transSnap.subText).toBe("夜色中的向日葵正静静摇曳");
    expect(transSnap.dualAlternate).toBe(false);
    expect(transSnap.hasTranslation).toBe(true);
    expect(transSnap.hasRomanization).toBe(true);

    const romaSnap = buildDesktopLyricsSnapshot({
      track,
      isPlaying: true,
      currentTimeSec: 11,
      layersData,
      yrcLyrics: { lines: [] },
      layout: "roma",
      sentAtMs: 1000,
    });
    expect(romaSnap.subText).toBe("yoru no himawari ga shizuka ni yurete iru");

    const dualSnap = buildDesktopLyricsSnapshot({
      track,
      isPlaying: true,
      currentTimeSec: 11,
      layersData,
      yrcLyrics: { lines: [] },
      layout: "dual",
      sentAtMs: 1000,
    });
    expect(dualSnap.subText).toBe("いつかの約束をそっと照らすように");
    expect(dualSnap.subMuted).toBe(true);
    expect(dualSnap.dualAlternate).toBe(true);

    const singleSnap = buildDesktopLyricsSnapshot({
      track,
      isPlaying: true,
      currentTimeSec: 11,
      layersData,
      yrcLyrics: { lines: [] },
      layout: "single",
      sentAtMs: 1000,
    });
    expect(singleSnap.subText).toBe("");
  });

  it("attaches matching yrc karaoke line and pairs secondary translation when available", () => {
    const layersData = parseLayers("[00:10.00]夜の向日葵", "[00:10.10]夜色中的向日葵", "");
    const yrcLyrics = parseYrc("[10000,2000](10000,500,0)夜(10500,500,0)の(11000,1000,0)向日葵");
    const snap = buildDesktopLyricsSnapshot({
      track: { id: "t-1", title: "夜の向日葵", artists: ["松本文紀"] },
      isPlaying: true,
      currentTimeSec: 10.6,
      layersData,
      yrcLyrics,
      layout: "trans",
      sentAtMs: 2000,
    });

    expect(snap.yrcLine?.words).toHaveLength(3);
    expect(snap.mainText).toBe("夜の向日葵");
    expect(snap.subText).toBe("夜色中的向日葵");
  });
});
