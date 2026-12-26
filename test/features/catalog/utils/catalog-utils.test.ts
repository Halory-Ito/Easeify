import { describe, expect, it } from "vite-plus/test";
import {
  aggregateAlbums,
  aggregateArtists,
  buildAlbumDetail,
  buildArtistDetail,
  formatTotalDuration,
} from "@/features/catalog/utils/catalog-utils";
import type { Track } from "@/lib/db/db";

function makeTrack(overrides: Partial<Track> & { id: string }): Track {
  return {
    source: "local",
    sourceId: overrides.id,
    title: "Untitled",
    artists: ["Artist A"],
    album: "Album A",
    durationSec: 200,
    liked: false,
    addedAt: 1000,
    ...overrides,
  };
}

describe("catalog-utils", () => {
  const sampleTracks: Track[] = [
    makeTrack({
      id: "t1",
      title: "空気力学少女と少年の詩",
      artists: ["はな"],
      album: "空気力学少女と少年の詩",
      durationSec: 260,
      hasCover: true,
      addedAt: 300,
    }),
    makeTrack({
      id: "t2",
      title: "you(Vocal)",
      artists: ["癒月", "dai"],
      album: "Thanks You",
      durationSec: 240,
      hasCover: true,
      addedAt: 200,
    }),
    makeTrack({
      id: "t3",
      title: "Thanks",
      artists: ["M.Graveyard", "dai"],
      album: "Thanks You",
      durationSec: 180,
      hasCover: false,
      addedAt: 100,
    }),
  ];

  it("aggregates artists including multi-artist collaborations sorted by track count", () => {
    const artists = aggregateArtists(sampleTracks);
    expect(artists[0]?.name).toBe("dai");
    expect(new Set(artists.map((a) => a.name))).toEqual(
      new Set(["dai", "M.Graveyard", "はな", "癒月"]),
    );
    const dai = artists.find((a) => a.name === "dai");
    expect(dai?.trackCount).toBe(2);
    expect(dai?.albumCount).toBe(1);
    expect(dai?.coverTrackId).toBe("t2");
  });

  it("aggregates albums and collects all contributing artists", () => {
    const albums = aggregateAlbums(sampleTracks);
    expect(albums[0]?.name).toBe("Thanks You");
    expect(albums[0]?.trackCount).toBe(2);
    expect(albums[0]?.artists).toEqual(["癒月", "dai", "M.Graveyard"]);
    expect(albums[0]?.coverTrackId).toBe("t2");
  });

  it("builds artist detail with matching tracks and albums", () => {
    const detail = buildArtistDetail(sampleTracks, "dai");
    expect(detail).not.toBeNull();
    expect(detail?.tracks).toHaveLength(2);
    expect(detail?.albums).toHaveLength(1);
    expect(detail?.totalDurationSec).toBe(420);
    expect(buildArtistDetail(sampleTracks, "NonExistent")).toBeNull();
  });

  it("builds album detail with optional artist scoping and graceful fallback", () => {
    const full = buildAlbumDetail(sampleTracks, "Thanks You");
    expect(full?.tracks).toHaveLength(2);

    const scoped = buildAlbumDetail(sampleTracks, "Thanks You", "癒月");
    expect(scoped?.tracks).toHaveLength(1);
    expect(scoped?.tracks[0]?.id).toBe("t2");

    // Non-matching artist filter falls back to the full album
    const fallback = buildAlbumDetail(sampleTracks, "Thanks You", "Other Artist");
    expect(fallback?.tracks).toHaveLength(2);
  });

  it("formats total durations cleanly", () => {
    expect(formatTotalDuration(45)).toBe("45 秒");
    expect(formatTotalDuration(185)).toBe("3 分 5 秒");
    expect(formatTotalDuration(3720)).toBe("1 小时 2 分钟");
  });
});
