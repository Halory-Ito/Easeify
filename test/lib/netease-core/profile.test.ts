import { describe, expect, it, vi } from "vite-plus/test";
import { loadUserProfile } from "@/lib/netease-core/profile";

describe("loadUserProfile", () => {
  it("combines account and detail responses and upgrades http image URLs", async () => {
    const api = {
      user_account: vi.fn().mockResolvedValue({
        body: {
          code: 200,
          account: { id: 123456 },
          profile: {
            nickname: "OldName",
            avatarUrl: "http://p1.music.126.net/old.jpg",
          },
        },
      }),
      user_detail_new: vi.fn().mockResolvedValue({
        body: {
          code: 200,
          level: 9,
          listenSongs: 4321,
          profile: {
            nickname: "EaseifyUser",
            avatarUrl: "http://p2.music.126.net/avatar.jpg",
            backgroundUrl: "http://p1.music.126.net/bg.jpg",
            signature: "  音乐不止于听觉  ",
          },
        },
      }),
      user_detail: vi.fn(),
    };

    const profile = await loadUserProfile(api, "MUSIC_U=abc");
    expect(api.user_detail_new).toHaveBeenCalledWith({ uid: "123456", cookie: "MUSIC_U=abc" });
    expect(api.user_detail).not.toHaveBeenCalled();
    expect(profile).toEqual({
      uid: "123456",
      nickname: "EaseifyUser",
      avatarUrl: "https://p2.music.126.net/avatar.jpg",
      backgroundUrl: "https://p1.music.126.net/bg.jpg",
      signature: "音乐不止于听觉",
      level: 9,
      listenSongs: 4321,
    });
  });

  it("falls back to user_detail when user_detail_new fails", async () => {
    const api = {
      user_account: vi.fn().mockResolvedValue({
        body: {
          code: 200,
          account: { id: 42 },
          profile: { nickname: "Backup" },
        },
      }),
      user_detail_new: vi.fn().mockRejectedValue(new Error("eapi error")),
      user_detail: vi.fn().mockResolvedValue({
        body: {
          code: 200,
          level: 8,
          profile: {
            nickname: "Backup",
            backgroundUrl: "https://p1.music.126.net/fallback-bg.jpg",
          },
        },
      }),
    };

    const profile = await loadUserProfile(api, "MUSIC_U=abc");
    expect(profile?.level).toBe(8);
    expect(profile?.backgroundUrl).toBe("https://p1.music.126.net/fallback-bg.jpg");
  });

  it("falls back to user_level when user_detail omits level and strips untrusted URLs", async () => {
    const api = {
      user_account: vi.fn().mockResolvedValue({
        body: {
          code: 200,
          account: { id: "9988" },
          profile: {
            nickname: "FallbackUser",
            avatarUrl: "https://evil.example.com/a.jpg",
            backgroundUrl: "https://p1.music.126.net/safe-bg.jpg",
            signature: "",
          },
        },
      }),
      user_detail: vi.fn().mockRejectedValue(new Error("timeout")),
      user_level: vi.fn().mockResolvedValue({
        body: {
          code: 200,
          data: { level: 7 },
        },
      }),
    };

    const profile = await loadUserProfile(api, "MUSIC_U=abc");
    expect(profile).toEqual({
      uid: "9988",
      nickname: "FallbackUser",
      avatarUrl: undefined,
      backgroundUrl: "https://p1.music.126.net/safe-bg.jpg",
      signature: undefined,
      level: 7,
      listenSongs: undefined,
    });
  });

  it("returns null when cookie is expired or account is missing", async () => {
    const api = {
      user_account: vi.fn().mockResolvedValue({
        body: { code: 200, account: null, profile: null },
      }),
      user_detail: vi.fn(),
    };

    expect(await loadUserProfile(api, "MUSIC_U=expired")).toBeNull();
    expect(api.user_detail).not.toHaveBeenCalled();
  });
});
