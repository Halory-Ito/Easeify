import { afterEach, expect, it, vi } from "vite-plus/test";
import { cardStyles, parseCardStyle, useCardStyle } from "@/features/settings/hooks/use-card-style";

afterEach(() => {
  vi.unstubAllGlobals();
  useCardStyle.setState({ style: "elevated" });
});

it("persists and restores each supported style", () => {
  const setItem = vi.fn();
  vi.stubGlobal("localStorage", { setItem });
  for (const style of Object.keys(cardStyles)) {
    useCardStyle.getState().select(parseCardStyle(style));
    expect(useCardStyle.getState().style).toBe(style);
    expect(setItem).toHaveBeenLastCalledWith("easeify:card-style", style);
  }
});

it("defaults to elevated for invalid or missing preferences", () => {
  for (const value of [null, "", "old", "toString"]) expect(parseCardStyle(value)).toBe("elevated");
});

it("keeps preview and cards in sync even if persistence fails", () => {
  vi.stubGlobal("localStorage", {
    setItem() {
      throw new Error("storage unavailable");
    },
  });
  useCardStyle.getState().select("glass");
  expect(useCardStyle.getState().style).toBe("glass");
});
