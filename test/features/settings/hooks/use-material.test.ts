import { expect, it } from "vite-plus/test";
import { parseMaterial, resolveMaterial } from "@/features/settings/hooks/use-material";

it("uses adaptive surfaces only when automatic mode has a wallpaper", () => {
  expect(resolveMaterial(parseMaterial(null), true)).toBe("adaptive");
  expect(resolveMaterial(parseMaterial("unknown"), false)).toBe("solid");
  for (const mode of ["glass", "solid", "translucent"] as const) {
    expect(resolveMaterial(parseMaterial(mode), true)).toBe(mode);
    expect(resolveMaterial(parseMaterial(mode), false)).toBe(mode);
  }
});
