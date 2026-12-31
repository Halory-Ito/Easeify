import { describe, expect, it, vi } from "vite-plus/test";
import {
  createNeteaseScraperAdapter,
  type NeteaseScraperApiModule,
} from "@/lib/netease-core/scraper-adapter";

function makeMockApi(overrides: Partial<NeteaseScraperApiModule> = {}): NeteaseScraperApiModule {
  return {
    cloudsearch: vi.fn().mockResolvedValue({ status: 200, body: { code: 200, result: {} } }),
    artist_album: vi.fn().mockResolvedValue({
      status: 200,
      body: { code: 200, hotAlbums: [], more: false },
    }),
    album: vi.fn().mockResolvedValue({ status: 200, body: { code: 200, songs: [] } }),
    song_detail: vi.fn().mockResolvedValue({ status: 200, body: { code: 200, songs: [] } }),
    song_wiki_summary: vi.fn().mockResolvedValue({ status: 200, body: { code: 200 } }),
    artist_detail: vi.fn().mockResolvedValue({ status: 200, body: { code: 200 } }),
    artist_desc: vi.fn().mockResolvedValue({ status: 200, body: { code: 200 } }),
    lyric: vi.fn().mockResolvedValue({ status: 200, body: { code: 200 } }),
    lyric_new: vi.fn().mockResolvedValue({ status: 200, body: { code: 200 } }),
    ...overrides,
  };
}

describe("netease scraper-adapter hierarchical matching", () => {
  it("matches tracks hierarchically via Artist -> Album -> Track before flat song search", async () => {
    const cloudsearch = vi.fn().mockImplementation(async (params?: Record<string, unknown>) => {
      if (params?.type === 100) {
        return {
          status: 200,
          body: {
            code: 200,
            result: {
              artists: [{ id: 10, name: "松本文紀", alias: ["Fuminori Matsumoto"] }],
            },
          },
        };
      }
      throw new Error(`Unexpected flat search type=${String(params?.type)}`);
    });

    const artist_album = vi.fn().mockResolvedValue({
      status: 200,
      body: {
        code: 200,
        more: false,
        hotAlbums: [
          { id: 100, name: "Other Album", artist: { id: 10, name: "松本文紀" } },
          {
            id: 200,
            name: "素晴らしき日々 サウンドトラック",
            artist: { id: 10, name: "松本文紀" },
            picUrl: "http://p1.music.126.net/subahibi.jpg",
          },
        ],
      },
    });

    const album = vi.fn().mockResolvedValue({
      status: 200,
      body: {
        code: 200,
        album: {
          id: 200,
          name: "素晴らしき日々 サウンドトラック",
          picUrl: "http://p1.music.126.net/subahibi.jpg",
        },
        songs: [
          {
            id: 9001,
            name: "空気力学少女と少年の詩",
            ar: [{ id: 10, name: "松本文紀" }],
            dt: 280000,
          },
          {
            id: 9002,
            name: "夜の向日葵",
            ar: [{ id: 10, name: "松本文紀" }],
            dt: 245000,
          },
        ],
      },
    });

    const song_detail = vi.fn().mockResolvedValue({
      status: 200,
      body: {
        code: 200,
        songs: [
          {
            id: 9002,
            name: "夜の向日葵",
            ar: [{ id: 10, name: "松本文紀" }],
            al: {
              id: 200,
              name: "素晴らしき日々 サウンドトラック",
              picUrl: "http://p1.music.126.net/subahibi.jpg",
            },
            dt: 245000,
          },
        ],
      },
    });

    const api = makeMockApi({ cloudsearch, artist_album, album, song_detail });
    const adapter = createNeteaseScraperAdapter(() => api);

    const matched = await adapter.matchTrack?.(
      {
        title: "夜の向日葵",
        artists: ["松本文紀"],
        album: "素晴らしき日々 サウンドトラック",
        durationSec: 245,
      },
      { cookie: "MUSIC_U=test" },
    );

    expect(matched?.providerId).toBe("9002");
    expect(matched?.albumId).toBe("200");
    expect(matched?.coverUrl).toBe("https://p1.music.126.net/subahibi.jpg");
    expect(artist_album).toHaveBeenCalledWith(expect.objectContaining({ id: "10" }));
    expect(album).toHaveBeenCalledWith(expect.objectContaining({ id: "200" }));
    expect(cloudsearch).toHaveBeenCalledTimes(1);
    expect(cloudsearch).toHaveBeenCalledWith(expect.objectContaining({ type: 100 }));
  });

  it("falls back to Album -> Track for compilation albums with placeholder artists", async () => {
    const cloudsearch = vi.fn().mockImplementation(async (params?: Record<string, unknown>) => {
      if (params?.type === 10) {
        return {
          status: 200,
          body: {
            code: 200,
            result: {
              albums: [{ id: 300, name: "ATRI OST", artists: [{ name: "松本文紀" }] }],
            },
          },
        };
      }
      return { status: 200, body: { code: 200, result: {} } };
    });

    const album = vi.fn().mockResolvedValue({
      status: 200,
      body: {
        code: 200,
        album: { id: 300, name: "ATRI OST", picUrl: "https://p1.music.126.net/atri.jpg" },
        songs: [
          {
            id: 777,
            name: "Dear Moments",
            tns: ["亲爱的时光"],
            ar: [{ name: "松本文紀" }],
            dt: 190000,
          },
        ],
      },
    });

    const song_detail = vi.fn().mockResolvedValue({
      status: 200,
      body: {
        code: 200,
        songs: [
          {
            id: 777,
            name: "Dear Moments",
            ar: [{ name: "松本文紀" }],
            al: { id: 300, name: "ATRI OST", picUrl: "https://p1.music.126.net/atri.jpg" },
            dt: 190000,
          },
        ],
      },
    });

    const api = makeMockApi({ cloudsearch, album, song_detail });
    const adapter = createNeteaseScraperAdapter(() => api);

    const matched = await adapter.matchTrack?.(
      {
        title: "亲爱的时光",
        artists: ["Various Artists"],
        album: "ATRI OST",
        durationSec: 190,
      },
      { cookie: "MUSIC_U=test" },
    );

    expect(matched?.providerId).toBe("777");
    expect(cloudsearch).toHaveBeenCalledWith(expect.objectContaining({ type: 10 }));
    expect(cloudsearch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 100 }));
  });

  it("does not pick an unrelated track inside a matched album and falls back to song search", async () => {
    const cloudsearch = vi.fn().mockImplementation(async (params?: Record<string, unknown>) => {
      if (params?.type === 100) {
        return {
          status: 200,
          body: { code: 200, result: { artists: [{ id: 10, name: "歌手A" }] } },
        };
      }
      if (params?.type === 1) {
        return {
          status: 200,
          body: {
            code: 200,
            result: {
              songs: [
                {
                  id: 5001,
                  name: "Target Song",
                  ar: [{ name: "歌手A" }],
                  al: { id: 500, name: "Single Edition" },
                  dt: 200000,
                },
              ],
            },
          },
        };
      }
      return { status: 200, body: { code: 200, result: {} } };
    });

    const artist_album = vi.fn().mockResolvedValue({
      status: 200,
      body: {
        code: 200,
        more: false,
        hotAlbums: [{ id: 400, name: "Album X", artist: { id: 10, name: "歌手A" } }],
      },
    });

    const album = vi.fn().mockResolvedValue({
      status: 200,
      body: {
        code: 200,
        album: { id: 400, name: "Album X" },
        songs: [
          { id: 4001, name: "Completely Different Track", ar: [{ name: "歌手A" }], dt: 200000 },
        ],
      },
    });

    const song_detail = vi.fn().mockResolvedValue({
      status: 200,
      body: {
        code: 200,
        songs: [
          {
            id: 5001,
            name: "Target Song",
            ar: [{ name: "歌手A" }],
            al: { id: 500, name: "Single Edition" },
            dt: 200000,
          },
        ],
      },
    });

    const api = makeMockApi({ cloudsearch, artist_album, album, song_detail });
    const adapter = createNeteaseScraperAdapter(() => api);

    const matched = await adapter.matchTrack?.(
      {
        title: "Target Song",
        artists: ["歌手A"],
        album: "Album X",
        durationSec: 200,
      },
      { cookie: "MUSIC_U=test" },
    );

    expect(matched?.providerId).toBe("5001");
  });
});
