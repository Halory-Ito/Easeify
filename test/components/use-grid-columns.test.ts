import { expect, it } from "vite-plus/test";
import { resolveGridColumns } from "@/components/use-grid-columns";

it("computes responsive grid column counts for standard and horizontal card styles", () => {
  expect(resolveGridColumns(1000, 1280, false)).toBe(5);
  expect(resolveGridColumns(700, 800, false)).toBe(3);
  expect(resolveGridColumns(400, 500, false)).toBe(2);

  expect(resolveGridColumns(900, 1280, true)).toBe(3);
  expect(resolveGridColumns(600, 1280, true)).toBe(2);
  expect(resolveGridColumns(260, 500, true)).toBe(1);
});
