import { expect, it } from "vite-plus/test";
import { panelLayout, parseWidths } from "@/components/layout/use-panel-widths";

it("restores each saved panel independently and ignores invalid data", () => {
  expect(parseWidths("broken")).toEqual({});
  expect(parseWidths('{"left":-1,"right":"300"}')).toEqual({});
  expect(parseWidths('{"left":280,"right":null}')).toEqual({ left: 280 });
  const saved = parseWidths('{"left":270,"right":380}');
  const layout = panelLayout(1200, true, true, saved);
  expect(layout.left.width).toBe(270);
  expect(layout.right.width).toBe(380);
});

it("constrains both panels temporarily and releases space when a panel closes", () => {
  const saved = { left: 400, right: 500 };
  const narrow = panelLayout(900, true, true, saved);
  expect(narrow.left.width + narrow.right.width).toBeLessThanOrEqual(900 - 32 - 360);
  expect(panelLayout(900, true, false, saved).left.width).toBe(400);
  expect(panelLayout(900, false, true, saved).right.width).toBe(500);
  const wide = panelLayout(1500, true, true, saved);
  expect(wide.left.width).toBe(400);
  expect(wide.right.width).toBe(500);
});

it("keeps the original desktop defaults and bounds oversized preferences", () => {
  const defaults = panelLayout(1200, true, true, {});
  expect(defaults.left.width).toBe(248);
  expect(defaults.right.width).toBe(360);
  const wide = panelLayout(1800, true, true, { left: 9999, right: 9999 });
  expect(wide.left.width).toBe(420);
  expect(wide.right.width).toBe(560);
});

it("accounts for removed outer shell padding and splitter widths in available width", () => {
  const saved = { left: 400, right: 500 };
  const withMargins = panelLayout(900, true, true, saved, 16, 8);
  const withoutMargins = panelLayout(900, true, true, saved, 0, 0);
  expect(withoutMargins.left.width + withoutMargins.right.width).toBe(
    withMargins.left.width + withMargins.right.width + 32,
  );
});
