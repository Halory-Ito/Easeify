import { expect, it, vi } from "vite-plus/test";
import { loadPlaylist, loadUserPlaylists, loadMusicCloud } from "@/server/netease-playlist";

it("reads cloud metadata, falls back to upload fields and advances by raw page length", async () => {
  const api = {
    user_account: async () => ({ body: { code: 200, account: { id: 42 } } }),
    user_cloud: vi.fn(async () => ({
      body: {
        code: 200,
        count: 54,
        data: [
          { songId: 1, simpleSong: { id: 1, name: "A", dt: 123000, ar: [{ name: "Artist" }] } },
          {
            songId: 2,
            fileName: "B.mp3",
            bitrate: 320,
            songName: "B",
            artist: "Singer",
            album: "Album",
            simpleSong: null,
          },
          { fileName: "missing id" },
        ],
      },
    })),
  };
  const page = await loadMusicCloud(api, "MUSIC_U=test", 50);
  expect(page).toMatchObject({
    uid: "42",
    next: 53,
    tracks: [
      { id: "1", title: "A", durationSec: 123 },
      {
        id: "2",
        cloudFile: { level: "exhigh", format: "MP3", bitrateKbps: 320 },
        title: "B",
        artists: ["Singer"],
        album: "Album",
      },
    ],
  });
  expect(
    await loadMusicCloud(
      { ...api, user_account: async () => ({ body: { code: 301 } }) },
      "invalid",
      0,
    ),
  ).toBeNull();
  expect(api.user_cloud).toHaveBeenCalledTimes(1);
});

it("lists the signed-in user's created and collected playlists with pagination", async () => {
  const api = {
    user_account: async () => ({ body: { code: 200, account: { id: 42 } } }),
    user_playlist: vi.fn(async () => ({
      body: {
        code: 200,
        more: true,
        playlist: [
          { id: 1, name: "A", userId: 42, trackCount: 5 },
          { id: 2, name: "B", userId: 99, trackCount: 10 },
        ],
      },
    })),
  };
  const result = await loadUserPlaylists(api, "MUSIC_U=test", 50);
  expect(api.user_playlist).toHaveBeenCalledWith({
    uid: "42",
    cookie: "MUSIC_U=test",
    limit: 50,
    offset: 50,
  });
  expect(result?.items.map((item) => item.collected)).toEqual([false, true]);
  expect(result?.next).toBe(52);
  expect(
    await loadUserPlaylists(
      { ...api, user_account: async () => ({ body: { code: 301 } }) },
      "invalid",
      0,
    ),
  ).toBeNull();
  expect(api.user_playlist).toHaveBeenCalledTimes(1);
});
import {
  DAILY_RECOMMEND_SOURCE,
  parseImportPlaylistTarget,
  playlistIdFromInput,
} from "@/features/library/utils/playlist-id";

it("accepts playlist IDs, web and mobile shares, and daily recommendation links", () => {
  for (const input of [
    "123",
    "https://music.163.com/#/playlist?id=123&uid=1",
    "分享 https://y.music.163.com/m/playlist?id=123",
    "https://music.163.com/playlist/123",
  ]) {
    expect(playlistIdFromInput(input)).toBe("123");
    expect(parseImportPlaylistTarget(input)).toEqual({ kind: "playlist", playlistId: "123" });
  }
  for (const input of [
    DAILY_RECOMMEND_SOURCE,
    "https://music.163.com/#/discover/recommend/taste",
    "https://music.163.com/discover/recommend/taste/",
    "分享 https://y.music.163.com/m/discover/recommend/taste?from=share",
  ]) {
    expect(parseImportPlaylistTarget(input)).toEqual({ kind: "daily" });
    expect(playlistIdFromInput(input)).toBeNull();
  }
  for (const input of [
    "0",
    "https://music.163.com/song?id=123",
    "https://example.com/playlist?id=123",
    "https://example.com/discover/recommend/taste",
  ]) {
    expect(playlistIdFromInput(input)).toBeNull();
    expect(parseImportPlaylistTarget(input)).toBeNull();
  }
});

it("fills missing details in playlist order and rejects incomplete lists", async () => {
  const playlist = {
    name: "收藏",
    trackIds: [3, 1, 2, 3].map((id) => ({ id })),
    tracks: [{ id: 1, name: "First" }],
  };
  const api = {
    playlist_detail: async () => ({ body: { code: 200, playlist } }),
    song_detail: vi.fn(async () => ({
      body: {
        code: 200,
        songs: [
          { id: 2, name: "Second" },
          { id: 3, name: "Third" },
        ],
      },
    })),
  };
  const list = await loadPlaylist(api, "123", "MUSIC_U=test");
  expect(api.song_detail).toHaveBeenCalledWith({ ids: "3,2", cookie: "MUSIC_U=test" });
  expect(list?.tracks.map((track) => track.id)).toEqual(["3", "1", "2"]);
  api.song_detail.mockResolvedValueOnce({ body: { code: 200, songs: [] } });
  expect(await loadPlaylist(api, "123")).toBeNull();
});
