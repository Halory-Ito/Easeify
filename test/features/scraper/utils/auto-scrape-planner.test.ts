import { describe, expect, it } from "vite-plus/test";
import { planAutoScrapeTargets } from "@/features/scraper/utils/auto-scrape-planner";
import { buildAlbumProfileKey, type Track } from "@/lib/db/db";

function makeTrack(overrides: Partial<Track> & { id: string }): Track {
  return {
    source: "local",
    sourceId: overrides.id,
    title: "Song",
    artists: ["周杰伦"],
    album: "范特西",
    durationSec: 210,
    liked: false,
    addedAt: 1,
    hasCover: false,
    hasLyrics: false,
    ...overrides,
  };
}

describe("planAutoScrapeTargets", () => {
  it("plans missing tracks, artists, and albums while deduplicating across added tracks", () => {
    const added: Track[] = [
      makeTrack({
        id: "t1",
        title: "爱在西元前",
        artists: ["周杰伦"],
        album: "范特西",
        hasCover: false,
        hasLyrics: false,
      }),
      makeTrack({
        id: "t2",
        title: "简单爱",
        artists: ["周杰伦", "方文山"],
        album: "范特西",
        hasCover: true,
        hasLyrics: true,
      }),
      makeTrack({
        id: "t3",
        title: "无名曲",
        artists: ["未知艺术家"],
        album: "未知专辑",
        hasCover: false,
        hasLyrics: true,
      }),
    ];

    const plan = planAutoScrapeTargets(added, new Set(), new Set());

    expect(plan.tracks.map((t) => t.id)).toEqual(["t1", "t2", "t3"]);
    expect(plan.artists).toEqual(["周杰伦", "方文山"]);
    expect(plan.albums).toEqual([
      {
        key: buildAlbumProfileKey("范特西", "周杰伦"),
        albumName: "范特西",
        artist: "周杰伦",
      },
    ]);
  });

  it("skips artists and albums that already have cached profiles", () => {
    const added: Track[] = [
      makeTrack({
        id: "t1",
        artists: ["林俊杰", "邓紫棋"],
        album: "江南",
        hasCover: true,
        hasLyrics: false,
      }),
      makeTrack({
        id: "t2",
        artists: ["林俊杰"],
        album: "曹操",
        hasCover: true,
        hasLyrics: true,
      }),
    ];

    const plan = planAutoScrapeTargets(
      added,
      new Set(["林俊杰"]),
      new Set([buildAlbumProfileKey("江南", "林俊杰"), buildAlbumProfileKey("曹操")]),
    );

    expect(plan.tracks.map((t) => t.id)).toEqual(["t1", "t2"]);
    expect(plan.artists).toEqual(["邓紫棋"]);
    expect(plan.albums).toEqual([]);
  });
});

it("includes imported cloud tracks with a cover but missing lyrics", () => {
  const cloud = makeTrack({
    id: "netease:42",
    source: "netease",
    sourceId: "42",
    coverUrl: "https://example.com/cover.jpg",
  });
  const plan = planAutoScrapeTargets([cloud, cloud], new Set(), new Set());
  expect(plan.tracks).toEqual([cloud]);
});
