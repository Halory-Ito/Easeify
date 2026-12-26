import { expect, it, vi } from "vite-plus/test";
import { loadRecommendations, recommendationTracks } from "@/server/netease-recommendations";

const song = {
  id: 42,
  name: "测试",
  ar: [{ name: "演唱者" }],
  al: { name: "专辑", picUrl: "http://p1.music.126.net/cover.jpg" },
  dt: 123400,
};
function mockApi() {
  return {
    user_account: vi.fn(async () => ({ body: { code: 200, account: { id: 1 } } })),
    playlist_track_all: vi.fn(async () => ({ body: { code: 200, songs: [song] } })),
    recommend_songs: vi.fn(async () => ({
      body: { code: 200, data: { dailySongs: [{ ...song, id: 43 }] } },
    })),
  };
}

it("maps song metadata and drops invalid entries", () => {
  expect(recommendationTracks([{}, song])).toEqual([
    {
      id: "42",
      title: "测试",
      artists: ["演唱者"],
      album: "专辑",
      durationSec: 123,
      coverUrl: "https://p1.music.126.net/cover.jpg",
    },
  ]);
  expect(recommendationTracks([])).toEqual([]);
  expect(recommendationTracks(undefined)).toBeNull();
});

it("requests the personalized radar and daily lists with the same session", async () => {
  const api = mockApi();
  const result = await loadRecommendations(api, "MUSIC_U=test");
  expect(api.playlist_track_all).toHaveBeenCalledWith({ cookie: "MUSIC_U=test", id: 3136952023 });
  expect(api.recommend_songs).toHaveBeenCalledWith({ cookie: "MUSIC_U=test" });
  expect(result?.radar?.[0]?.id).toBe("42");
  expect(result?.daily?.[0]?.id).toBe("43");
});

it("does not request recommendations for an expired account", async () => {
  const api = mockApi();
  const result = await loadRecommendations(
    { ...api, user_account: async () => ({ body: { code: 301 } }) },
    "MUSIC_U=expired",
  );
  expect(result).toBeNull();
  expect(api.playlist_track_all).not.toHaveBeenCalled();
  expect(api.recommend_songs).not.toHaveBeenCalled();
});

it("retains daily songs when the radar endpoint fails", async () => {
  const api = mockApi();
  api.playlist_track_all.mockRejectedValueOnce(new Error("offline"));
  const result = await loadRecommendations(api, "MUSIC_U=test");
  expect(result?.radar).toBeNull();
  expect(result?.daily).toHaveLength(1);
});
