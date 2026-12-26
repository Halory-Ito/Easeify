import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import type { Track } from "@/lib/db/db";
import { ListeningSession } from "@/features/player/lib/listening-session";

const mocks = vi.hoisted(() => ({
  add: vi.fn(async () => 7),
  update: vi.fn(async () => 1),
  report: vi.fn(async () => true),
  settings: { reportListening: true, neteaseCookie: "MUSIC_U=test", neteaseCookieEnabled: true },
}));
vi.mock("@/lib/db/db", () => ({ getEaseifyDb: () => ({ playHistory: mocks }) }));
vi.mock("@/server/netease", () => ({ reportListeningFn: mocks.report }));
vi.mock("@/features/scraper/hooks/use-scraper-settings", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/scraper/hooks/use-scraper-settings")>();
  return {
    ...actual,
    readScraperSettings: () => ({ ...mocks.settings }),
  };
});

const song: Track = {
  id: "netease:23",
  source: "netease",
  sourceId: "23",
  title: "test",
  artists: [],
  album: "",
  durationSec: 120,
  liked: false,
  addedAt: 0,
};
let now = 0;
beforeEach(() => {
  now = 0;
  mocks.settings.reportListening = true;
  mocks.settings.neteaseCookie = "MUSIC_U=test";
  mocks.settings.neteaseCookieEnabled = true;
  vi.stubGlobal("navigator", { onLine: true });
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it("records one online snapshot and excludes suspended time across resume and seek", async () => {
  const session = new ListeningSession(song);
  session.resume();
  now = 1200;
  session.resume();
  now = 2800;
  session.suspend();
  now = 50000;
  session.resume();
  now += 2400;
  session.finish();
  session.finish();
  await vi.waitFor(() => expect(mocks.update).toHaveBeenLastCalledWith(7, { listenedSec: 5 }));
  expect(mocks.add).toHaveBeenCalledTimes(1);
  expect(mocks.add).toHaveBeenCalledWith(expect.objectContaining({ onlineTrack: song }));
  expect(mocks.report).toHaveBeenCalledTimes(1);
  expect(mocks.report).toHaveBeenCalledWith({
    data: { id: "23", time: 5, cookie: "MUSIC_U=test" },
  });
});

it("keeps unmatched local plays private and records each repeat", () => {
  for (let i = 0; i < 2; i++) {
    const session = new ListeningSession({ ...song, source: "local", id: "local:1" });
    session.resume();
    now += 5000;
    session.finish();
  }
  expect(mocks.add).toHaveBeenCalledTimes(2);
  expect(mocks.report).not.toHaveBeenCalled();
});

it("reports only the matched provider ID for a local song", () => {
  const session = new ListeningSession({
    ...song,
    source: "local",
    id: "local:1",
    onlineMatch: { ...song, provider: "netease", providerId: "55", score: 99 },
  });
  session.resume();
  now = 5000;
  session.finish();
  expect(mocks.report).toHaveBeenCalledWith({
    data: { id: "55", time: 5, cookie: "MUSIC_U=test" },
  });
});

it.each(["disabled", "revoked", "changed", "short"])("skips reporting when %s", (reason) => {
  mocks.settings.reportListening = reason !== "disabled";
  const session = new ListeningSession(song);
  session.resume();
  now = reason === "short" ? 900 : 5000;
  mocks.settings.reportListening = reason !== "revoked";
  if (reason === "changed") mocks.settings.neteaseCookie = "MUSIC_U=other";
  session.finish();
  expect(mocks.report).not.toHaveBeenCalled();
});

it("defers offline reports until reconnect and sends only once", () => {
  const events = new EventTarget();
  vi.stubGlobal("window", events);
  vi.stubGlobal("navigator", { onLine: false });
  const session = new ListeningSession(song);
  session.resume();
  now = 3000;
  session.finish();
  expect(mocks.report).not.toHaveBeenCalled();
  events.dispatchEvent(new Event("online"));
  events.dispatchEvent(new Event("online"));
  expect(mocks.report).toHaveBeenCalledTimes(1);
});
