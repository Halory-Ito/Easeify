import { describe, expect, it } from "vite-plus/test";
import { isLanguageMatchedFont, sortFontsByLanguage } from "@/features/settings/utils/font-sorting";

describe("font-sorting", () => {
  it("detects both Chinese-named and Romanized Chinese fonts for zh-CN", () => {
    expect(isLanguageMatchedFont("朱雀仿宋（预览测试版）", "zh-CN")).toBe(true);
    expect(isLanguageMatchedFont("微软雅黑", "zh-CN")).toBe(true);
    expect(isLanguageMatchedFont("Microsoft YaHei", "zh-CN")).toBe(true);
    expect(isLanguageMatchedFont("LXGW WenKai", "zh-CN")).toBe(true);
    expect(isLanguageMatchedFont("Noto Sans SC", "zh-CN")).toBe(true);
    expect(isLanguageMatchedFont("Arial", "zh-CN")).toBe(false);
    expect(isLanguageMatchedFont("Consolas", "zh-CN")).toBe(false);
  });

  it("places zh-CN fonts ahead of non-Chinese fonts while keeping each group sorted", () => {
    const input = ["Arial", "朱雀仿宋", "Consolas", "Microsoft YaHei", "Verdana", "思源黑体"];
    const sorted = sortFontsByLanguage(input, "zh-CN");

    const chineseCount = 3;
    expect(new Set(sorted.slice(0, chineseCount))).toEqual(
      new Set(["朱雀仿宋", "Microsoft YaHei", "思源黑体"]),
    );
    expect(sorted.slice(chineseCount)).toEqual(["Arial", "Consolas", "Verdana"]);
  });
});
