import { describe, expect, it } from "vite-plus/test";
import {
  computeLikedSummary,
  filterLikedTracks,
  getTopLikedArtists,
} from "@/features/liked/utils/liked-tracks";
import type { Track } from "@/lib/db/db";

function makeTrack(overrides: Partial<Track>): Track {
  return {
    id: "t-1",
    source: "local",
    sourceId: "t-1",
    title: "Song",
    artists: ["Artist"],
    album: "Album",
    durationSec: 180,
    liked: true,
    addedAt: 0,
    ...overrides,
  };
}

describe("liked-tracks", () => {
  const sampleTracks: Track[] = [
    makeTrack({
      id: "l-1",
      source: "local",
      title: "夢の歩みを見上げて",
      artists: ["松本文紀"],
      album: "サクラノ詩",
      durationSec: 240,
    }),
    makeTrack({
      id: "n-1",
      source: "netease",
      sourceId: "1001",
      title: "親愛なるあの日々へ",
      artists: ["松本文紀"],
      album: "ATRI OST",
      durationSec: 180,
    }),
    makeTrack({
      id: "l-2",
      source: "local",
      title: "Merry Christmas Mr. Lawrence",
      artists: ["坂本龍一", "松本文紀"],
      album: "Coda",
      durationSec: 300,
    }),
  ];

  it("summarizes counts, unique artists, and total duration", () => {
    expect(computeLikedSummary(sampleTracks)).toEqual({
      total: 3,
      localCount: 2,
      onlineCount: 1,
      artistCount: 2,
      totalDurationSec: 720,
    });
  });

  it("ranks top artists by track count without double-counting duplicates within one track", () => {
    expect(getTopLikedArtists(sampleTracks)).toEqual([
      { name: "松本文紀", count: 3 },
      { name: "坂本龍一", count: 1 },
    ]);
  });

  it("filters by source, artist, and keyword", () => {
    expect(
      filterLikedTracks(sampleTracks, { source: "online", artist: null, keyword: "" }).map(
        (t) => t.id,
      ),
    ).toEqual(["n-1"]);

    expect(
      filterLikedTracks(sampleTracks, { source: "all", artist: "坂本龍一", keyword: "" }).map(
        (t) => t.id,
      ),
    ).toEqual(["l-2"]);

    expect(
      filterLikedTracks(sampleTracks, { source: "all", artist: null, keyword: "ATRI" }).map(
        (t) => t.id,
      ),
    ).toEqual(["n-1"]);
  });
});
