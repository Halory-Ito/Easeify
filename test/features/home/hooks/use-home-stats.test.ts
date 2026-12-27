import { describe, expect, it } from "vite-plus/test";
import { computeHomeStats, formatListenDuration } from "@/features/home/hooks/use-home-stats";
import type { PlayHistoryItem, Track } from "@/lib/db/db";

function makeTrack(overrides: Partial<Track>): Track {
  return {
    id: "t-1",
    source: "local",
    sourceId: "t-1",
    title: "Song",
    artists: ["Artist"],
    album: "Album",
    durationSec: 200,
    liked: false,
    addedAt: 0,
    ...overrides,
  };
}

describe("use-home-stats", () => {
  it("computes local library, lossless, liked, and listening stats accurately", () => {
    const now = new Date(2026, 11, 27, 16, 0, 0).getTime();
    const todayMorning = new Date(2026, 11, 27, 9, 0, 0).getTime();
    const yesterday = new Date(2026, 11, 26, 22, 0, 0).getTime();

    const tracks: Track[] = [
      makeTrack({
        id: "l-1",
        title: "Track A",
        artists: ["松本文紀"],
        album: "ATRI OST",
        liked: true,
        audioQuality: { tier: "lossless", badge: "SQ", format: "FLAC", lossless: true },
      }),
      makeTrack({
        id: "l-2",
        title: "Track B",
        artists: ["松本文紀", "坂本龍一"],
        album: "Sakura OST",
        liked: false,
        audioQuality: { tier: "hq", badge: "HQ", format: "MP3", lossless: false },
      }),
      makeTrack({
        id: "n-1",
        source: "netease",
        sourceId: "1001",
        title: "Online Track",
        artists: ["Online Artist"],
        album: "Online Album",
        liked: true,
      }),
    ];

    const history: PlayHistoryItem[] = [
      { id: 1, trackId: "l-1", playedAt: todayMorning, listenedSec: 180 },
      { id: 2, trackId: "l-1", playedAt: todayMorning + 300_000, listenedSec: 240 },
      { id: 3, trackId: "n-1", playedAt: yesterday, listenedSec: 3600 },
    ];

    const stats = computeHomeStats({
      tracks,
      playlistCount: 5,
      playlistFolderCount: 2,
      localFolderCount: 1,
      likedArtistCount: 2,
      likedAlbumCount: 1,
      history,
      now,
    });

    expect(stats).toEqual({
      localTrackCount: 2,
      losslessCount: 1,
      artistCount: 2,
      albumCount: 2,
      playlistCount: 5,
      playlistFolderCount: 2,
      localFolderCount: 1,
      likedCount: 2,
      likedArtistCount: 2,
      likedAlbumCount: 1,
      totalPlays: 3,
      todayPlays: 2,
      totalListenSec: 4020,
      uniquePlayedCount: 2,
    });
  });

  it("formats listening duration into hours and minutes", () => {
    expect(formatListenDuration(0)).toEqual({ hours: 0, minutes: 0 });
    expect(formatListenDuration(4020)).toEqual({ hours: 1, minutes: 7 });
    expect(formatListenDuration(-10)).toEqual({ hours: 0, minutes: 0 });
  });
});
