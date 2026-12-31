import { describe, it, expect, vi, beforeEach } from "vite-plus/test";
import type { Track } from "@/lib/db/db";
import { readSongInfo } from "@/lib/scraper/track-info";
import { albumContents } from "@/features/scraper/utils/album-contents";
import { scrapeAndSaveTrack } from "@/features/scraper/utils/auto-scrape-runner";

const mock = vi.hoisted(() => ({
  fetch: vi.fn(),
  get: vi.fn(),
  update: vi.fn(),
  lyrics: vi.fn(),
  remove: vi.fn(),
  failure: vi.fn(),
  old: vi.fn(),
}));
vi.mock("@/lib/scraper/client", () => ({ scraperClient: { scrapeTrackMetadata: mock.fetch } }));
vi.mock("@/lib/db/db", () => ({
  getEaseifyDb: () => ({
    tracks: { get: mock.get, update: mock.update },
    lyrics: { put: mock.lyrics },
    scrapeFailures: { get: mock.old, put: mock.failure, delete: mock.remove },
    transaction: (_mode: string, _table: unknown, run: () => Promise<void>) => run(),
  }),
}));

const track: Track = {
  id: "local:test",
  source: "local",
  sourceId: "test",
  title: "示例",
  artists: ["甲"],
  album: "专辑",
  durationSec: 100,
  liked: false,
  addedAt: 1,
};
const song = { title: "示例", providerId: "123", artists: ["甲"], durationSec: 100 };
const match = { ...song, album: "专辑", provider: "netease" as const, score: 90 };

describe("metadata", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mock.get.mockResolvedValue(track);
    mock.update.mockResolvedValue(1);
  });
  it("extracts genres and unique contributors", () => {
    expect(
      readSongInfo(
        { uiElement: { mainTitle: { title: "曲风" } }, items: [{ name: "民谣" }] },
        "[00:00]作词：甲\n作词：甲\n作曲:乙\n编曲:丙",
      ),
    ).toEqual({
      genres: ["民谣"],
      credits: [
        { role: "作词", name: "甲" },
        { role: "作曲", name: "乙" },
        { role: "编曲", name: "丙" },
      ],
    });
  });
  it("counts each local file once and respects linked IDs", () => {
    const rows = albumContents(
      [song, { ...song, providerId: "222" }, { ...song, providerId: "333", title: "不同歌名" }],
      [track, { ...track, id: "b", onlineMatch: { ...match, providerId: "333" } }],
    );
    expect(rows.map((r) => r.missing)).toEqual([false, true, false]);
  });
  it("does not count a streaming entry or a different recording as local", () => {
    expect(
      albumContents(
        [song],
        [
          { ...track, source: "netease", sourceId: "123" },
          { ...track, durationSec: 135 },
        ],
      )[0].missing,
    ).toBe(true);
  });
  it("saves the selected ID and romanization, then clears failures", async () => {
    mock.fetch.mockResolvedValue({ match, lyrics: { lrc: "sample", romalrc: "romanized" } });
    await scrapeAndSaveTrack(track, {}, { providerTrackId: "123" });
    expect(mock.fetch).toHaveBeenCalledWith(
      expect.objectContaining({ providerTrackId: "123" }),
      {},
    );
    expect(mock.update).toHaveBeenCalledWith(
      track.id,
      expect.objectContaining({ onlineMatch: expect.objectContaining({ providerId: "123" }) }),
    );
    expect(mock.lyrics).toHaveBeenCalledWith(expect.objectContaining({ romalrc: "romanized" }));
    expect(mock.remove).toHaveBeenCalledWith("track:" + track.id);
  });
  it("reads the latest binding and preserves existing lyrics", async () => {
    mock.get.mockResolvedValue({ ...track, onlineMatch: match, hasLyrics: true });
    mock.fetch.mockResolvedValue({ match, lyrics: { lrc: "sample" } });
    await scrapeAndSaveTrack(track, {}, { preserveExisting: true });
    expect(mock.fetch).toHaveBeenCalledWith(
      expect.objectContaining({ providerTrackId: "123" }),
      {},
    );
    expect(mock.lyrics).not.toHaveBeenCalled();
  });
  it("drops stale providerTrackId when rematch is requested", async () => {
    mock.get.mockResolvedValue({ ...track, onlineMatch: match, hasLyrics: true });
    mock.fetch.mockResolvedValue({ match, lyrics: { lrc: "fresh" } });
    await scrapeAndSaveTrack(track, {}, { preserveExisting: false, rematch: true });
    expect(mock.fetch).toHaveBeenCalledWith(
      expect.objectContaining({ providerTrackId: undefined }),
      {},
    );
    expect(mock.lyrics).toHaveBeenCalledWith(expect.objectContaining({ lrc: "fresh" }));
  });
  it("records repeated failures without keeping cookies", async () => {
    mock.old.mockResolvedValue({ attempts: 1 });
    mock.fetch.mockResolvedValue(null);
    await expect(scrapeAndSaveTrack(track, { cookie: "private" })).rejects.toThrow();
    expect(mock.failure).toHaveBeenCalledWith(
      expect.objectContaining({ attempts: 2, trackId: track.id }),
    );
    expect(JSON.stringify(mock.failure.mock.calls)).not.toContain("private");
  });
});
