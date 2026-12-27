import { describe, expect, it } from "vite-plus/test";
import {
  filterBatchDownloadableTracks,
  resolveBatchDownloadQuality,
} from "@/features/netease/utils/download-track-file";
import type { Track } from "@/lib/db/db";
import type { NeteaseTrackQualityOption } from "@/lib/netease";

function makeTrack(overrides: Partial<Track>): Track {
  return {
    id: "t-1",
    source: "netease",
    sourceId: "1001",
    title: "Song",
    artists: ["Artist"],
    album: "Album",
    durationSec: 180,
    liked: false,
    addedAt: 0,
    ...overrides,
  };
}

describe("download-track-file", () => {
  it("picks exact preferred downloadable quality when available", () => {
    const options: NeteaseTrackQualityOption[] = [
      { level: "standard", playable: true, downloadable: true },
      { level: "exhigh", playable: true, downloadable: true },
      { level: "lossless", playable: true, downloadable: true },
    ];
    expect(resolveBatchDownloadQuality(options, "exhigh")?.level).toBe("exhigh");
  });

  it("falls back to highest downloadable quality below preferred", () => {
    const options: NeteaseTrackQualityOption[] = [
      { level: "standard", playable: true, downloadable: true },
      { level: "higher", playable: true, downloadable: true },
      { level: "exhigh", playable: true, downloadable: false },
      { level: "lossless", playable: true, downloadable: false },
    ];
    expect(resolveBatchDownloadQuality(options, "lossless")?.level).toBe("higher");
  });

  it("falls back to lowest higher quality when only a higher tier (e.g. cloud FLAC) is downloadable", () => {
    const options: NeteaseTrackQualityOption[] = [
      { level: "standard", playable: false, downloadable: false },
      {
        level: "lossless",
        playable: true,
        downloadable: true,
        cloudFile: {
          level: "lossless",
          format: "flac",
          bitrateKbps: 900,
          size: 30_000_000,
        },
      },
    ];
    const picked = resolveBatchDownloadQuality(options, "exhigh");
    expect(picked?.level).toBe("lossless");
    expect(picked?.cloudFile?.format).toBe("flac");
  });

  it("skips excluded levels and returns null when nothing is downloadable", () => {
    const options: NeteaseTrackQualityOption[] = [
      { level: "exhigh", playable: true, downloadable: true },
      { level: "hires", playable: true, downloadable: true },
    ];
    expect(resolveBatchDownloadQuality(options, "hires", new Set(["hires"]))?.level).toBe("exhigh");
    expect(resolveBatchDownloadQuality(options, "hires", new Set(["hires", "exhigh"]))).toBeNull();
    expect(resolveBatchDownloadQuality([], "lossless")).toBeNull();
  });

  it("filters only online downloadable tracks and counts skipped local tracks", () => {
    const tracks: Track[] = [
      makeTrack({ id: "online-1", source: "netease", sourceId: "1" }),
      makeTrack({
        id: "local-1",
        source: "local",
        sourceId: "file-1",
        onlineMatch: {
          provider: "netease",
          providerId: "2",
          title: "Song",
          artists: ["Artist"],
          album: "Album",
          durationSec: 180,
          score: 1,
        },
      }),
      makeTrack({ id: "online-2", source: "netease", sourceId: "3" }),
      makeTrack({ id: "online-empty", source: "netease", sourceId: "" }),
    ];

    const result = filterBatchDownloadableTracks(tracks);
    expect(result.downloadable.map((t) => t.id)).toEqual(["online-1", "online-2"]);
    expect(result.skippedLocalCount).toBe(1);
  });
});
