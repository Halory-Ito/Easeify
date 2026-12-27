import { describe, expect, it, vi } from "vite-plus/test";
import {
  fetchNeteaseAlbumDetailTracks,
  fetchNeteaseArtistTopSongs,
  fetchNeteaseLyrics,
  fetchNeteaseTrackQualities,
  type NeteaseOnlineApi,
  parseSearchTracks,
  parseTrackQualityOptions,
  resolveNeteaseTrackUrl,
  scanDownloadQualities,
  scanPlaybackQualities,
  searchNeteaseAlbums,
  searchNeteaseArtists,
  searchNeteaseTracks,
  toSafeHttpsAudioUrl,
} from "@/server/netease-online";

describe("toSafeHttpsAudioUrl", () => {
  it("upgrades http audio urls and rejects unsafe schemes", () => {
    expect(toSafeHttpsAudioUrl("http://m701.music.126.net/a.mp3")).toBe(
      "https://m701.music.126.net/a.mp3",
    );
    expect(toSafeHttpsAudioUrl("https://m801.music.126.net/b.flac")).toBe(
      "https://m801.music.126.net/b.flac",
    );
    expect(toSafeHttpsAudioUrl("javascript:alert(1)")).toBeNull();
    expect(toSafeHttpsAudioUrl("")).toBeNull();
  });
});

describe("searchNeteaseTracks", () => {
  it("parses valid songs and returns total count", async () => {
    const api: NeteaseOnlineApi = {
      cloudsearch: vi.fn(async () => ({
        body: {
          code: 200,
          result: {
            songCount: 42,
            songs: [
              {
                id: 186016,
                name: "晴天",
                ar: [{ name: "周杰伦" }],
                al: { name: "叶惠美", picUrl: "http://p1.music.126.net/cover.jpg" },
                dt: 269000,
              },
              { id: "bad", name: "" },
            ],
          },
        },
      })),
      song_url_v1: vi.fn(),
      lyric: vi.fn(),
    };

    const result = await searchNeteaseTracks(api, {
      keyword: "晴天",
      limit: 20,
      offset: 0,
      cookie: "MUSIC_U=token",
    });

    expect(result.total).toBe(42);
    expect(result.tracks).toEqual([
      {
        id: "186016",
        title: "晴天",
        artists: ["周杰伦"],
        album: "叶惠美",
        coverUrl: "https://p1.music.126.net/cover.jpg",
        durationSec: 269,
      },
    ]);
  });

  it("ignores non-array search payloads", () => {
    expect(parseSearchTracks(null)).toEqual([]);
  });
});

describe("resolveNeteaseTrackUrl", () => {
  it("falls back to lower quality when higher tier has no url and flags trials", async () => {
    const songUrlV1 = vi
      .fn()
      .mockResolvedValueOnce({ body: { data: [{ id: 100, url: null }] } })
      .mockResolvedValueOnce({ body: { data: [{ id: 100, url: null }] } })
      .mockResolvedValueOnce({
        body: {
          data: [
            {
              id: 100,
              url: "http://m701.music.126.net/demo.mp3",
              br: 320000,
              size: 4096000,
              type: "mp3",
              level: "exhigh",
              freeTrialInfo: { start: 0, end: 30 },
            },
          ],
        },
      });

    const api: NeteaseOnlineApi = {
      cloudsearch: vi.fn(),
      song_url_v1: songUrlV1,
      lyric: vi.fn(),
    };

    const resolved = await resolveNeteaseTrackUrl(api, {
      trackId: "100",
      level: "lossless",
      cookie: "MUSIC_U=token",
    });

    expect(songUrlV1).toHaveBeenCalledTimes(3);
    expect(songUrlV1).toHaveBeenNthCalledWith(1, {
      id: "100",
      level: "lossless",
      cookie: "MUSIC_U=token",
      crypto: "eapi",
    });
    expect(songUrlV1).toHaveBeenNthCalledWith(2, {
      id: "100",
      level: "lossless",
      cookie: "MUSIC_U=token",
      crypto: "weapi",
    });
    expect(songUrlV1).toHaveBeenNthCalledWith(3, {
      id: "100",
      level: "exhigh",
      cookie: "MUSIC_U=token",
      crypto: "eapi",
    });
    expect(resolved).toEqual({
      url: "https://m701.music.126.net/demo.mp3",
      level: "exhigh",
      format: "MP3",
      bitrateKbps: 320,
      size: 4096000,
      isTrial: true,
      trialStartSec: 0,
      trialEndSec: 30,
    });
  });

  it("returns null url when all tiers fail", async () => {
    const api: NeteaseOnlineApi = {
      cloudsearch: vi.fn(),
      song_url_v1: vi.fn(async () => ({ body: { data: [{ url: null }] } })),
      song_url: vi.fn(async () => ({ body: { data: [{ url: null }] } })),
      lyric: vi.fn(),
    };

    const resolved = await resolveNeteaseTrackUrl(api, {
      trackId: "100",
      level: "standard",
      cookie: "MUSIC_U=token",
    });

    expect(resolved).toEqual({ url: null });
  });
});

describe("fetchNeteaseLyrics", () => {
  it("falls back from lyric_new to lyric when lrc is empty", async () => {
    const api: NeteaseOnlineApi = {
      cloudsearch: vi.fn(),
      song_url_v1: vi.fn(),
      lyric_new: vi.fn(async () => ({ body: { lrc: { lyric: "" } } })),
      lyric: vi.fn(async () => ({
        body: {
          lrc: { lyric: "[00:01.00]Hello" },
          tlyric: { lyric: "[00:01.00]你好" },
        },
      })),
    };

    const result = await fetchNeteaseLyrics(api, {
      trackId: "100",
      cookie: "MUSIC_U=token",
    });

    expect(result).toEqual({
      lrc: "[00:01.00]Hello",
      tlyric: "[00:01.00]你好",
      romalrc: undefined,
      yrc: undefined,
    });
  });
});

describe("parseTrackQualityOptions & fetchNeteaseTrackQualities", () => {
  it("keeps download privileges separate from playback and respects explicit denial", () => {
    const rights = {
      maxBrLevel: "hires",
      playMaxBrLevel: "hires",
      downloadMaxBrLevel: "hires",
      dlLevel: "lossless",
      dl: 999000,
    };
    const options = parseTrackQualityOptions({}, rights);
    expect(options.map((item) => item.downloadable)).toEqual([false, true, true, true, true]);
    expect(options.every((item) => item.playable)).toBe(true);
    expect(
      parseTrackQualityOptions({}, { ...rights, dl: 0 }).some((item) => item.downloadable),
    ).toBe(false);
  });
  it("shows only supported song qualities and marks tiers above user privilege as unplayable", () => {
    // Song supports up to lossless (no hr), user can only play up to exhigh
    const options = parseTrackQualityOptions(
      { l: { br: 128000 }, h: { br: 320000 }, sq: { br: 999000 }, hr: null },
      { maxBrLevel: "lossless", playMaxBrLevel: "exhigh", maxbr: 999000, pl: 320000 },
    );

    expect(options).toEqual([
      { level: "lossless", downloadable: false, playable: false },
      { level: "exhigh", downloadable: false, playable: true },
      { level: "higher", downloadable: false, playable: true },
      { level: "standard", downloadable: false, playable: true },
    ]);
  });

  it("enables all supported qualities including Hi-Res for high-tier accounts", async () => {
    const api: NeteaseOnlineApi = {
      cloudsearch: vi.fn(),
      song_url_v1: vi.fn(),
      lyric: vi.fn(),
      song_detail: vi.fn(async () => ({
        body: {
          songs: [{ id: 100, l: {}, h: {}, sq: {}, hr: {} }],
          privileges: [
            {
              id: 100,
              maxBrLevel: "hires",
              playMaxBrLevel: "jymaster",
              maxbr: 1999000,
              pl: 1999000,
            },
          ],
        },
      })),
    };

    const options = await fetchNeteaseTrackQualities(api, {
      trackId: "100",
      cookie: "MUSIC_U=token",
    });

    expect(options).toEqual([
      ...["jymaster", "vivid", "dolby", "sky", "jyeffect", "hires"].map((level) => ({
        level,
        downloadable: false,
        playable: true,
      })),
      { level: "lossless", downloadable: false, playable: true },
      { level: "exhigh", downloadable: false, playable: true },
      { level: "higher", downloadable: false, playable: true },
      { level: "standard", downloadable: false, playable: true },
    ]);
  });

  it("marks all supported tiers unplayable when privilege plLevel is none", () => {
    const options = parseTrackQualityOptions(
      { l: {}, h: {}, sq: null, hr: null },
      { maxBrLevel: "exhigh", playMaxBrLevel: "none", pl: 0 },
    );

    expect(options).toEqual([
      { level: "exhigh", downloadable: false, playable: false },
      { level: "higher", downloadable: false, playable: false },
      { level: "standard", downloadable: false, playable: false },
    ]);
  });
});

describe("artist & album online search and detail", () => {
  it("searches artists and albums and fetches their tracks", async () => {
    const api: NeteaseOnlineApi = {
      cloudsearch: vi
        .fn()
        .mockResolvedValueOnce({
          body: {
            result: {
              artistCount: 2,
              artists: [
                {
                  id: 14594,
                  name: "坂本龍一",
                  alias: ["Ryuichi Sakamoto"],
                  picUrl: "http://p1.music.126.net/artist.jpg",
                  musicSize: 500,
                  albumSize: 60,
                },
              ],
            },
          },
        })
        .mockResolvedValueOnce({
          body: {
            result: {
              albumCount: 3,
              albums: [
                {
                  id: 489923,
                  name: "Merry Christmas Mr. Lawrence",
                  picUrl: "http://p1.music.126.net/album.jpg",
                  artist: { name: "坂本龍一" },
                  size: 19,
                  publishTime: 420566400000,
                },
              ],
            },
          },
        }),
      artist_top_song: vi.fn(async () => ({
        body: {
          songs: [
            {
              id: 4875306,
              name: "Merry Christmas Mr. Lawrence",
              ar: [{ name: "坂本龍一" }],
              al: { name: "Merry Christmas Mr. Lawrence", picUrl: "http://p1.music.126.net/a.jpg" },
              dt: 276000,
            },
          ],
        },
      })),
      album: vi.fn(async () => ({
        body: {
          album: {
            id: 489923,
            name: "Merry Christmas Mr. Lawrence",
            picUrl: "http://p1.music.126.net/album.jpg",
            artist: { name: "坂本龍一" },
          },
          songs: [
            {
              id: 4875306,
              name: "Merry Christmas Mr. Lawrence",
              ar: [{ name: "坂本龍一" }],
              al: { name: "Merry Christmas Mr. Lawrence" },
              dt: 276000,
            },
          ],
        },
      })),
      song_url_v1: vi.fn(),
      lyric: vi.fn(),
    };

    const artists = await searchNeteaseArtists(api, {
      keyword: "坂本",
      limit: 20,
      offset: 0,
      cookie: "MUSIC_U=x",
    });
    expect(artists.total).toBe(2);
    expect(artists.artists[0]).toMatchObject({
      id: "14594",
      name: "坂本龍一",
      avatarUrl: "https://p1.music.126.net/artist.jpg",
    });

    const albums = await searchNeteaseAlbums(api, {
      keyword: "Merry",
      limit: 20,
      offset: 0,
      cookie: "MUSIC_U=x",
    });
    expect(albums.total).toBe(3);
    expect(albums.albums[0]).toMatchObject({
      id: "489923",
      name: "Merry Christmas Mr. Lawrence",
      artists: ["坂本龍一"],
      coverUrl: "https://p1.music.126.net/album.jpg",
    });

    const topSongs = await fetchNeteaseArtistTopSongs(api, {
      artistId: "14594",
      cookie: "MUSIC_U=x",
    });
    expect(topSongs).toHaveLength(1);
    expect(topSongs[0].id).toBe("4875306");

    const albumDetail = await fetchNeteaseAlbumDetailTracks(api, {
      albumId: "489923",
      cookie: "MUSIC_U=x",
    });
    expect(albumDetail.album?.id).toBe("489923");
    expect(albumDetail.tracks).toHaveLength(1);
  });
});

describe("strict download quality", () => {
  it.each([
    { level: "standard", type: "mp3" },
    { level: "lossless", type: "flac" },
    { type: "flac" },
    { level: "hires", type: "mp3" },
    { level: "hires", type: "flac", freeTrialInfo: { start: 0, end: 30 } },
    { level: "hires", type: "flac" },
  ])("checks %o without falling back", async (item) => {
    const url = "https://m701.music.126.net/a.flac";
    const api = {
      cloudsearch: vi.fn(),
      lyric: vi.fn(),
      song_url: vi.fn(),
      song_url_v1: vi.fn(async () => ({ body: { data: [{ url, ...item }] } })),
    };
    const result = await resolveNeteaseTrackUrl(
      api,
      { trackId: "1", level: "hires", cookie: "MUSIC_U=test" },
      "download",
    );
    expect(result.url).toBe(
      item.level === "hires" && item.type === "flac" && !("freeTrialInfo" in item) ? url : null,
    );
    expect(api.song_url_v1).toHaveBeenCalledTimes(1);
    expect(api.song_url).not.toHaveBeenCalled();
  });
});

it("finishes all eligible checks before listing downloads and rejects downgraded or trial results", async () => {
  const api: NeteaseOnlineApi = {
    cloudsearch: vi.fn(),
    lyric: vi.fn(),
    song_detail: vi.fn(async () => ({
      body: { songs: [{}], privileges: [{ maxBrLevel: "hires", dlLevel: "lossless" }] },
    })),
    song_url_v1: vi.fn(async ({ level }) => ({
      body: {
        data: [
          {
            url: "https://m701.music.126.net/a.mp3",
            type: "mp3",
            level: level === "lossless" ? "exhigh" : level,
            freeTrialInfo: level === "exhigh" ? { start: 0, end: 30 } : null,
          },
        ],
      },
    })),
  };
  const result = await scanDownloadQualities(api, { trackId: "1", cookie: "MUSIC_U=test" });
  expect(vi.mocked(api.song_url_v1).mock.calls.map(([arg]) => arg?.level)).toEqual([
    "lossless",
    "exhigh",
    "higher",
    "standard",
  ]);
  expect(result.map((x) => x.downloadable)).toEqual([false, false, false, true, true]);
  expect(JSON.stringify(result)).not.toContain("https:");
});

describe("scanPlaybackQualities", () => {
  it("probes each eligible playback tier and rejects downgraded or trial-only higher tiers", async () => {
    const api: NeteaseOnlineApi = {
      cloudsearch: vi.fn(),
      lyric: vi.fn(),
      song_detail: vi.fn(async () => ({
        body: { songs: [{}], privileges: [{ maxBrLevel: "hires", playMaxBrLevel: "hires" }] },
      })),
      song_url_v1: vi.fn(async ({ level }) => {
        if (level === "hires") {
          return {
            body: {
              data: [{ url: "https://m701.music.126.net/a.mp3", type: "mp3", level: "standard" }],
            },
          };
        }
        if (level === "lossless") {
          return {
            body: {
              data: [{ url: "https://m701.music.126.net/a.mp3", type: "mp3", level: "lossless" }],
            },
          };
        }
        if (level === "exhigh") {
          return {
            body: {
              data: [
                {
                  url: "https://m701.music.126.net/a.mp3",
                  type: "mp3",
                  level: "exhigh",
                  freeTrialInfo: { start: 0, end: 30 },
                },
              ],
            },
          };
        }
        return {
          body: {
            data: [{ url: "https://m701.music.126.net/a.mp3", type: "mp3", level: "standard" }],
          },
        };
      }),
    };

    const result = await scanPlaybackQualities(api, { trackId: "1", cookie: "MUSIC_U=test" });
    expect(vi.mocked(api.song_url_v1).mock.calls.map(([arg]) => arg?.level)).toEqual([
      "hires",
      "lossless",
      "exhigh",
      "higher",
      "standard",
    ]);
    expect(result.map((x) => ({ level: x.level, playable: x.playable }))).toEqual([
      { level: "hires", playable: false },
      { level: "lossless", playable: false },
      { level: "exhigh", playable: false },
      { level: "higher", playable: false },
      { level: "standard", playable: true },
    ]);
    expect(JSON.stringify(result)).not.toContain("https:");
  });

  it("keeps the matching trial tier playable when no full-length stream is available", async () => {
    const api: NeteaseOnlineApi = {
      cloudsearch: vi.fn(),
      lyric: vi.fn(),
      song_detail: vi.fn(async () => ({
        body: { songs: [{}], privileges: [{ maxBrLevel: "hires", playMaxBrLevel: "hires" }] },
      })),
      song_url_v1: vi.fn(async () => ({
        body: {
          data: [
            {
              url: "https://m701.music.126.net/trial.mp3",
              type: "mp3",
              level: "standard",
              freeTrialInfo: { start: 0, end: 30 },
            },
          ],
        },
      })),
    };

    const result = await scanPlaybackQualities(api, { trackId: "1" });
    expect(result.map((x) => ({ level: x.level, playable: x.playable }))).toEqual([
      { level: "hires", playable: false },
      { level: "lossless", playable: false },
      { level: "exhigh", playable: false },
      { level: "higher", playable: false },
      { level: "standard", playable: true },
    ]);
  });
});

it("checks all ten levels separately and rejects special mixes downgraded to Hi-Res", async () => {
  const api: NeteaseOnlineApi = {
    cloudsearch: vi.fn(),
    lyric: vi.fn(),
    song_detail: vi.fn(async () => ({
      body: {
        songs: [{}],
        privileges: [
          {
            maxBrLevel: "jymaster",
            playMaxBrLevel: "jymaster",
            downloadMaxBrLevel: "jymaster",
            dl: 1999000,
          },
        ],
      },
    })),
    song_url_v1: vi.fn(async ({ level }) => ({
      body: {
        data: [
          {
            url: "https://m701.music.126.net/a.flac",
            type: "flac",
            level: level === "sky" ? "hires" : level,
          },
        ],
      },
    })),
  };
  const params = { trackId: "1", cookie: "MUSIC_U=test" };
  const playback = await scanPlaybackQualities(api, params);
  const downloads = await scanDownloadQualities(api, params);
  expect(playback.map((item) => item.level)).toEqual([
    "jymaster",
    "vivid",
    "dolby",
    "sky",
    "jyeffect",
    "hires",
    "lossless",
    "exhigh",
    "higher",
    "standard",
  ]);
  expect(playback.filter((item) => !item.playable).map((item) => item.level)).toEqual(["sky"]);
  expect(downloads.filter((item) => !item.downloadable).map((item) => item.level)).toEqual(["sky"]);
});

it("does not report the requested quality when the response omits the level", async () => {
  const api: NeteaseOnlineApi = {
    cloudsearch: vi.fn(),
    lyric: vi.fn(),
    song_url_v1: vi.fn(async () => ({
      body: { data: [{ url: "https://m701.music.126.net/song.mp3", type: "mp3", br: 128000 }] },
    })),
  };
  const stream = await resolveNeteaseTrackUrl(api, {
    trackId: "123",
    level: "lossless",
    cookie: "MUSIC_U=test",
  });
  expect(stream.level).toBeUndefined();
  expect(stream.bitrateKbps).toBe(128);
});
