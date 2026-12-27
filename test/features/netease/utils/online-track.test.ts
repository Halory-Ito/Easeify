import { describe, expect, it } from "vite-plus/test";
import type { Track } from "@/lib/db/db";
import {
  buildOnlineAudioQuality,
  resolveOnlineAudioLevel,
  resolvePlayableTrack,
  toNeteaseTrack,
} from "@/features/netease/utils/online-track";

const sampleDto = {
  id: "186016",
  title: "晴天",
  artists: ["周杰伦"],
  album: "叶惠美",
  coverUrl: "https://p1.music.126.net/cover.jpg",
  durationSec: 269,
};

const sampleLocal: Track = {
  id: "local:abc",
  source: "local",
  sourceId: "local:abc",
  title: "晴天",
  artists: ["周杰伦"],
  album: "叶惠美",
  durationSec: 269,
  liked: false,
  addedAt: 1,
};

describe("online-track helpers", () => {
  it("resolves matched local track only when preferLocal is enabled", () => {
    const matched = new Map<string, Track>([["186016", sampleLocal]]);

    const preferred = resolvePlayableTrack(sampleDto, matched, true);
    expect(preferred.isLocalMatch).toBe(true);
    expect(preferred.track.id).toBe("local:abc");

    const forcedOnline = resolvePlayableTrack(sampleDto, matched, false);
    expect(forcedOnline.isLocalMatch).toBe(false);
    expect(forcedOnline.track.id).toBe("netease:186016");
    expect(forcedOnline.track.source).toBe("netease");
  });

  it("builds stable online track metadata and quality badges", () => {
    const track = toNeteaseTrack(sampleDto);
    expect(track.id).toBe("netease:186016");
    expect(track.source).toBe("netease");
    expect(track.sourceId).toBe("186016");

    expect(
      buildOnlineAudioQuality({
        url: "https://m701.music.126.net/a.flac",
        level: "lossless",
        format: "FLAC",
        bitrateKbps: 999,
      }),
    ).toMatchObject({ tier: "lossless", badge: "SQ", lossless: true });

    expect(
      buildOnlineAudioQuality({
        url: "https://m701.music.126.net/b.mp3",
        level: "exhigh",
        format: "MP3",
        bitrateKbps: 320,
      }),
    ).toMatchObject({ tier: "hq", badge: "HQ", lossless: false });

    expect(
      resolveOnlineAudioLevel({
        url: "https://m701.music.126.net/c.flac",
        level: "jymaster",
        format: "FLAC",
      }),
    ).toBe("jymaster");
  });
});

it("shows only confirmed audio quality and handles downgraded streams", () => {
  const url = "https://m701.music.126.net/demo.mp3";
  expect(resolveOnlineAudioLevel({ url })).toBeNull();
  expect(buildOnlineAudioQuality({ url })).toBeUndefined();
  expect(resolveOnlineAudioLevel({ url, level: "lossless", format: "MP3", bitrateKbps: 320 })).toBe(
    "exhigh",
  );
  expect(resolveOnlineAudioLevel({ url, format: "MP3", bitrateKbps: 192 })).toBe("higher");
  expect(resolveOnlineAudioLevel({ url, format: "FLAC" })).toBe("lossless");
});
