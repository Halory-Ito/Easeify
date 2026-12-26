import { afterEach, expect, it, vi } from "vite-plus/test";
import { watchPlayerActivity } from "@/features/player/hooks/use-idle-controls";

afterEach(() => {
  vi.useRealTimers();
});

it("resets the idle countdown, wakes on keyboard input and stops on cleanup", () => {
  vi.useFakeTimers();
  const target = new EventTarget();
  const hidden = vi.fn();
  const stop = watchPlayerActivity(target, hidden);
  vi.advanceTimersByTime(4500);
  target.dispatchEvent(new Event("pointermove"));
  vi.advanceTimersByTime(4999);
  expect(hidden).not.toHaveBeenCalledWith(true);
  vi.advanceTimersByTime(1);
  expect(hidden).toHaveBeenLastCalledWith(true);
  target.dispatchEvent(new Event("keydown"));
  expect(hidden).toHaveBeenLastCalledWith(false);
  stop();
  hidden.mockClear();
  target.dispatchEvent(new Event("wheel"));
  vi.advanceTimersByTime(6000);
  expect(hidden).not.toHaveBeenCalled();
});

it("keeps controls visible until five seconds after release", () => {
  vi.useFakeTimers();
  const target = new EventTarget();
  const hidden = vi.fn();
  const stop = watchPlayerActivity(target, hidden);
  target.dispatchEvent(new Event("pointerdown"));
  vi.advanceTimersByTime(7000);
  expect(hidden).not.toHaveBeenCalledWith(true);
  target.dispatchEvent(new Event("pointerup"));
  vi.advanceTimersByTime(5000);
  expect(hidden).toHaveBeenLastCalledWith(true);
  stop();
});
