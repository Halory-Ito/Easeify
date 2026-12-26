import { QueryClient } from "@tanstack/react-query";
import { afterEach, it, expect, vi } from "vite-plus/test";
import { neteaseClient } from "@/lib/netease";
import { STALE_TIME } from "@/lib/query-freshness";
import {
  qualityOptionsFor,
  playbackOptions,
  neteasePlaylistQueryOptions,
} from "@/features/netease/queries/netease-queries";

vi.mock("@/lib/netease", () => ({
  neteaseClient: { getTrackQualities: vi.fn(), getTrackUrl: vi.fn(), getPlaylist: vi.fn() },
}));
const session = { cookie: "MUSIC_U=example", sessionId: 1 };
const client = new QueryClient();
afterEach(() => {
  client.clear();
  vi.useRealTimers();
  vi.clearAllMocks();
});
it("shares concurrent and fresh metadata but isolates sessions and refreshes stale entries", async () => {
  vi.useFakeTimers();
  const request = vi.spyOn(neteaseClient, "getTrackQualities").mockResolvedValue([]);
  const options = qualityOptionsFor("1", session);
  expect(JSON.stringify(options.queryKey)).not.toContain(session.cookie);
  await Promise.all([client.fetchQuery(options), client.fetchQuery(options)]);
  await client.fetchQuery(options);
  expect(request).toHaveBeenCalledTimes(1);
  await client.fetchQuery(qualityOptionsFor("1", { cookie: "", sessionId: 2 }));
  expect(request).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(STALE_TIME.STANDARD + 1);
  await client.fetchQuery(options);
  expect(request).toHaveBeenCalledTimes(3);
});
it("only coalesces simultaneous requests for playback URLs", async () => {
  const options = playbackOptions("1", "standard", session);
  const request = vi.spyOn(neteaseClient, "getTrackUrl").mockResolvedValue({ url: null });
  await Promise.all([client.fetchQuery(options), client.fetchQuery(options)]);
  expect(request).toHaveBeenCalledTimes(1);
  await client.fetchQuery(options);
  expect(request).toHaveBeenCalledTimes(2);
});
it("does not reuse a failed playlist response", async () => {
  const request = vi
    .spyOn(neteaseClient, "getPlaylist")
    .mockResolvedValueOnce(null)
    .mockResolvedValue({ id: "1", name: "test", tracks: [] });
  const options = neteasePlaylistQueryOptions("1", session);
  await expect(client.fetchQuery(options)).rejects.toThrow();
  await client.fetchQuery(options);
  await client.fetchQuery(options);
  expect(request).toHaveBeenCalledTimes(2);
});
