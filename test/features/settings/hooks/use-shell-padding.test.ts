import { afterEach, expect, it, vi } from "vite-plus/test";
import {
  parseRemoveShellPadding,
  useShellPadding,
} from "@/features/settings/hooks/use-shell-padding";

afterEach(() => {
  vi.unstubAllGlobals();
  useShellPadding.setState({ removePadding: false });
});

it("persists and restores the removePadding preference", () => {
  const setItem = vi.fn();
  vi.stubGlobal("localStorage", { setItem });

  useShellPadding.getState().setRemovePadding(true);
  expect(useShellPadding.getState().removePadding).toBe(true);
  expect(setItem).toHaveBeenLastCalledWith("easeify:shell-padding", "true");
  expect(parseRemoveShellPadding("true")).toBe(true);

  useShellPadding.getState().setRemovePadding(false);
  expect(useShellPadding.getState().removePadding).toBe(false);
  expect(setItem).toHaveBeenLastCalledWith("easeify:shell-padding", "false");
  expect(parseRemoveShellPadding("false")).toBe(false);
});

it("defaults to false for invalid or missing preferences", () => {
  for (const value of [null, "", "false", "1", "yes"]) {
    expect(parseRemoveShellPadding(value)).toBe(false);
  }
});

it("keeps state in sync even if persistence fails", () => {
  vi.stubGlobal("localStorage", {
    setItem() {
      throw new Error("storage unavailable");
    },
  });
  useShellPadding.getState().setRemovePadding(true);
  expect(useShellPadding.getState().removePadding).toBe(true);
});
