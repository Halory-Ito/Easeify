import { describe, expect, it } from "vite-plus/test";
import {
  getDynamicPlaylistKind,
  getNeteaseRefreshCycleKey,
  msUntilNextNeteaseRefresh,
  needsDynamicPlaylistSync,
  shouldNormalizeRadarTitle,
} from "@/features/library/utils/daily-sync";
import {
  DAILY_RECOMMEND_SOURCE,
  PRIVATE_RADAR_PLAYLIST_ID,
} from "@/features/library/utils/playlist-id";

describe("daily-sync utils", () => {
  it("recognizes daily recommendations and private radar as dynamic playlists", () => {
    expect(getDynamicPlaylistKind(DAILY_RECOMMEND_SOURCE)).toBe("daily");
    expect(getDynamicPlaylistKind(PRIVATE_RADAR_PLAYLIST_ID)).toBe("radar");
    expect(getDynamicPlaylistKind("daily:2026-12-26")).toBeNull();
    expect(getDynamicPlaylistKind("123456")).toBeNull();
    expect(getDynamicPlaylistKind(undefined)).toBeNull();
  });

  it("uses 06:00 Beijing Time (UTC+8) as the daily refresh cycle boundary", () => {
    // 2026-12-26 05:59:59 UTC+8 === 2026-12-25 21:59:59 UTC -> still 2026-12-25 cycle
    expect(getNeteaseRefreshCycleKey(Date.UTC(2026, 11, 25, 21, 59, 59))).toBe("2026-12-25");
    // 2026-12-26 06:00:00 UTC+8 === 2026-12-25 22:00:00 UTC -> rolls over to 2026-12-26 cycle
    expect(getNeteaseRefreshCycleKey(Date.UTC(2026, 11, 25, 22, 0, 0))).toBe("2026-12-26");
    // 2026-12-26 23:30:00 UTC+8 === 2026-12-26 15:30:00 UTC -> stays in 2026-12-26 cycle
    expect(getNeteaseRefreshCycleKey(Date.UTC(2026, 11, 26, 15, 30, 0))).toBe("2026-12-26");
  });

  it("computes delay until 1 minute after the next 06:00 Beijing Time boundary", () => {
    // 1 minute before 06:00 UTC+8 -> fires in 2 minutes (at 06:01 UTC+8)
    const beforeBoundary = Date.UTC(2026, 11, 25, 21, 59, 0);
    expect(msUntilNextNeteaseRefresh(beforeBoundary)).toBe(2 * 60 * 1000);

    // Exactly at 06:00 UTC+8 -> next rollover is 24h + 1m later
    const atBoundary = Date.UTC(2026, 11, 25, 22, 0, 0);
    expect(msUntilNextNeteaseRefresh(atBoundary)).toBe(24 * 60 * 60 * 1000 + 60 * 1000);
  });

  it("determines when a playlist needs daily sync", () => {
    expect(
      needsDynamicPlaylistSync(
        { sourceId: DAILY_RECOMMEND_SOURCE, lastSyncedCycle: "2026-12-25" },
        "2026-12-26",
      ),
    ).toBe(true);
    expect(
      needsDynamicPlaylistSync(
        { sourceId: DAILY_RECOMMEND_SOURCE, lastSyncedCycle: "2026-12-26" },
        "2026-12-26",
      ),
    ).toBe(false);
    expect(
      needsDynamicPlaylistSync(
        { sourceId: PRIVATE_RADAR_PLAYLIST_ID, lastSyncedCycle: undefined },
        "2026-12-26",
      ),
    ).toBe(true);
    expect(
      needsDynamicPlaylistSync({ sourceId: "999999", lastSyncedCycle: undefined }, "2026-12-26"),
    ).toBe(false);
  });

  it("normalizes NetEase auto-generated radar titles to 私人雷达 while preserving custom names", () => {
    expect(shouldNormalizeRadarTitle("今天《星が瞬くこんな夜に》爱不释耳|私人雷达")).toBe(true);
    expect(shouldNormalizeRadarTitle("私人雷达")).toBe(false);
    expect(shouldNormalizeRadarTitle("我的专属歌单")).toBe(false);
  });
});
