import { describe, expect, it } from "vite-plus/test";
import type { AudioQuality, Track } from "@/lib/db/db";
import {
  areSameSong,
  compareTrackQuality,
  createImportMatcher,
  resolvePlaylistTracks,
  findLocalVariantsForTrack,
  mergeLocalTrackVariants,
} from "@/features/local-music/utils/track-variants";

function makeTrack(overrides: Partial<Track> & { id: string }): Track {
  return {
    source: "local",
    sourceId: overrides.id,
    title: "Merry Christmas Mr. Lawrence",
    artists: ["坂本龍一"],
    album: "Merry Christmas Mr. Lawrence",
    durationSec: 276,
    liked: false,
    addedAt: 1000,
    ...overrides,
  };
}

it("matches imports by provider ID first and rejects conflicting IDs", () => {
  const online = makeTrack({ id: "netease:1", source: "netease", sourceId: "1" });
  const local = makeTrack({
    id: "local:a",
    onlineMatch: {
      provider: "netease",
      providerId: "1",
      title: online.title,
      artists: online.artists,
      album: online.album,
      durationSec: 276,
      score: 99,
    },
  });
  const match = createImportMatcher([local]);
  expect(match({ ...online, title: "Alternate title" })).toBe(local);
  const other = { ...online, id: "netease:2", sourceId: "2" };
  expect(match(other)).toBe(other);
});

it("selects the best matching file and falls back to online for other recordings", () => {
  const online = makeTrack({ id: "netease:1", source: "netease", sourceId: "1" });
  const best = makeTrack({ id: "local:best", audioQuality: hiRes });
  const match = createImportMatcher([makeTrack({ id: "local:mp3", audioQuality: hqMp3 }), best]);
  expect(match({ ...online, title: online.title.toUpperCase() })).toBe(best);
  expect(match({ ...online, album: "", durationSec: 278 })).toBe(best);
  for (const variant of [{ album: "Live" }, { durationSec: 310 }, { artists: ["Other"] }]) {
    const different = { ...online, ...variant };
    expect(match(different)).toBe(different);
  }
});

const hiRes: AudioQuality = {
  tier: "hi-res",
  badge: "Hi-Res",
  format: "FLAC",
  lossless: true,
  bitDepth: 24,
  sampleRate: 96000,
  bitrateKbps: 2800,
  fileSize: 90_000_000,
};

const sqFlac: AudioQuality = {
  tier: "lossless",
  badge: "SQ",
  format: "FLAC",
  lossless: true,
  bitDepth: 16,
  sampleRate: 44100,
  bitrateKbps: 900,
  fileSize: 32_000_000,
};

const hqMp3: AudioQuality = {
  tier: "hq",
  badge: "HQ",
  format: "MP3",
  lossless: false,
  bitrateKbps: 320,
  fileSize: 11_000_000,
};

const stdMp3: AudioQuality = {
  tier: "standard",
  badge: "MP3",
  format: "MP3",
  lossless: false,
  bitrateKbps: 128,
  fileSize: 4_500_000,
};

describe("track-variants", () => {
  it("orders higher audio quality variants first", () => {
    const list = [
      makeTrack({ id: "std", audioQuality: stdMp3 }),
      makeTrack({ id: "hi", audioQuality: hiRes }),
      makeTrack({ id: "hq", audioQuality: hqMp3 }),
      makeTrack({ id: "sq", audioQuality: sqFlac }),
    ];

    expect(list.sort(compareTrackQuality).map((t) => t.id)).toEqual(["hi", "sq", "hq", "std"]);
  });

  it("merges same local song with different qualities and keeps highest quality representative", () => {
    const mp3 = makeTrack({
      id: "local:mp3",
      audioQuality: hqMp3,
      liked: true,
      addedAt: 2000,
      onlineMatch: {
        provider: "netease",
        providerId: "4875306",
        title: "Merry Christmas Mr. Lawrence",
        artists: ["坂本龍一"],
        album: "Merry Christmas Mr. Lawrence",
        durationSec: 276,
        score: 98,
      },
    });
    const flac = makeTrack({
      id: "local:flac",
      audioQuality: hiRes,
      liked: false,
      addedAt: 1000,
    });
    const liveVersion = makeTrack({
      id: "local:live",
      album: "Playing the Piano 2009",
      audioQuality: sqFlac,
    });

    const merged = mergeLocalTrackVariants([mp3, flac, liveVersion]);

    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe("local:flac");
    expect(merged[0].liked).toBe(true);
    expect(merged[0].onlineMatch?.providerId).toBe("4875306");
    expect(merged[0].addedAt).toBe(2000);
    expect(merged[1].id).toBe("local:live");
  });

  it("merges copies with missing album when title, artists, and duration closely match", () => {
    const a = makeTrack({
      id: "local:a",
      album: "未知专辑",
      durationSec: 276,
      audioQuality: hqMp3,
    });
    const b = makeTrack({ id: "local:b", album: "", durationSec: 278, audioQuality: sqFlac });
    const c = makeTrack({ id: "local:c", album: "", durationSec: 340, audioQuality: sqFlac });

    expect(areSameSong(a, b)).toBe(true);
    expect(areSameSong(a, c)).toBe(false);
  });

  it("finds all local quality variants for both local and matched online tracks", () => {
    const mp3 = makeTrack({ id: "local:mp3", audioQuality: hqMp3 });
    const flac = makeTrack({
      id: "local:flac",
      audioQuality: hiRes,
      onlineMatch: {
        provider: "netease",
        providerId: "4875306",
        title: "Merry Christmas Mr. Lawrence",
        artists: ["坂本龍一"],
        album: "Merry Christmas Mr. Lawrence",
        durationSec: 276,
        score: 98,
      },
    });
    const other = makeTrack({ id: "local:other", title: "Energy Flow", audioQuality: sqFlac });

    expect(findLocalVariantsForTrack(mp3, [mp3, flac, other]).map((t) => t.id)).toEqual([
      "local:flac",
      "local:mp3",
    ]);

    const online = makeTrack({
      id: "netease:4875306",
      source: "netease",
      sourceId: "4875306",
    });
    expect(findLocalVariantsForTrack(online, [mp3, flac, other]).map((t) => t.id)).toEqual([
      "local:flac",
      "local:mp3",
    ]);
  });
});

it("prefers later downloads while retaining the original playlist link and fallback", () => {
  const online = makeTrack({ id: "netease:1", source: "netease", sourceId: "1" });
  const local = makeTrack({ id: "local:a" });
  const other = makeTrack({ id: "local:b", title: "Other" });
  const saved = [other, online];
  const result = resolvePlaylistTracks(saved, [local, other]);
  expect(result.tracks).toEqual([other, local]);
  expect(result.storedIds.get(local.id)).toBe(online.id);
  expect(resolvePlaylistTracks(saved, [other]).tracks).toEqual(saved);
  expect(resolvePlaylistTracks([online, local], [local]).tracks).toEqual([online, local]);
});
