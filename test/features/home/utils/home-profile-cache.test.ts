import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  areBlobsIdentical,
  clearCachedHomeProfile,
  hashCookieKey,
  HOME_PROFILE_CACHE_KEY,
  parseCachedHomeProfile,
  readCachedHomeProfile,
  sanitizeCachedNeteaseImageUrl,
  serializeCachedHomeProfile,
  writeCachedHomeProfile,
} from "@/features/home/utils/home-profile-cache";
import type { NeteaseUserProfileDTO } from "@/lib/netease";

const sampleProfile: NeteaseUserProfileDTO = {
  uid: "123456",
  nickname: "_karaku",
  avatarUrl: "https://p1.music.126.net/avatar.jpg",
  backgroundUrl: "https://p2.music.126.net/banner.jpg",
  signature: "Hello Easeify",
  level: 9,
  listenSongs: 15993,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("home-profile-cache", () => {
  it("binds cached profile to the active cookie without persisting the raw cookie", () => {
    const cookie = "MUSIC_U=secret-token-a";
    const serialized = serializeCachedHomeProfile(cookie, sampleProfile, 1_700_000_000_000);

    expect(serialized).not.toContain("secret-token-a");
    expect(parseCachedHomeProfile(serialized, cookie)).toEqual(sampleProfile);
    expect(parseCachedHomeProfile(serialized, "MUSIC_U=secret-token-b")).toBeNull();
    expect(parseCachedHomeProfile(serialized, "")).toBeNull();
    expect(hashCookieKey(cookie)).not.toBe(hashCookieKey("MUSIC_U=secret-token-b"));
  });

  it("rejects malformed cache payloads and untrusted image hosts", () => {
    const cookie = "MUSIC_U=valid";
    expect(parseCachedHomeProfile("not-json", cookie)).toBeNull();
    expect(parseCachedHomeProfile(null, cookie)).toBeNull();

    const tampered = JSON.stringify({
      cookieHash: hashCookieKey(cookie),
      profile: {
        ...sampleProfile,
        avatarUrl: "https://evil.example.com/a.jpg",
        backgroundUrl: "http://p1.music.126.net/bg.jpg",
      },
      cachedAt: 1,
    });

    expect(parseCachedHomeProfile(tampered, cookie)).toEqual({
      ...sampleProfile,
      avatarUrl: undefined,
      backgroundUrl: "https://p1.music.126.net/bg.jpg",
    });

    expect(sanitizeCachedNeteaseImageUrl("http://p3.music.126.net/test.png")).toBe(
      "https://p3.music.126.net/test.png",
    );
    expect(sanitizeCachedNeteaseImageUrl("javascript:alert(1)")).toBeUndefined();
  });

  it("reads, writes, and clears cached profile in localStorage safely", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    });

    const cookie = "MUSIC_U=account-1";
    writeCachedHomeProfile(cookie, sampleProfile);
    expect(store.has(HOME_PROFILE_CACHE_KEY)).toBe(true);
    expect(readCachedHomeProfile(cookie)).toEqual(sampleProfile);

    clearCachedHomeProfile();
    expect(readCachedHomeProfile(cookie)).toBeNull();
  });

  it("compares image blobs by size, mimeType, and bytes", async () => {
    const a = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/jpeg" });
    const b = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/jpeg" });
    const diffBytes = new Blob([new Uint8Array([1, 2, 3, 5])], { type: "image/jpeg" });
    const diffType = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/png" });

    expect(await areBlobsIdentical(a, b)).toBe(true);
    expect(await areBlobsIdentical(a, diffBytes)).toBe(false);
    expect(await areBlobsIdentical(a, diffType)).toBe(false);
  });
});
