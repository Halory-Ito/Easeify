import { afterEach, expect, it, vi } from "vite-plus/test";
import { scheduleFolderScans } from "@/features/local-music/utils/scan-schedule";

afterEach(() => {
  vi.useRealTimers();
});

it("runs once on startup, then every 15 minutes until disposed", () => {
  vi.useFakeTimers();
  const scan = vi.fn();
  const stop = scheduleFolderScans(scan);
  vi.advanceTimersByTime(150);
  expect(scan).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(15 * 60_000 - 151);
  expect(scan).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  expect(scan).toHaveBeenCalledTimes(2);
  stop();
  vi.advanceTimersByTime(30 * 60_000);
  expect(scan).toHaveBeenCalledTimes(2);
});

it("cancels the startup scan on an immediate unmount", () => {
  vi.useFakeTimers();
  const scan = vi.fn();
  scheduleFolderScans(scan)();
  vi.advanceTimersByTime(30 * 60_000);
  expect(scan).not.toHaveBeenCalled();
});
