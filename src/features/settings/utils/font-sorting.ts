import type { UiLanguage } from "@/features/settings/hooks/use-language";

const CJK_CHAR_RE = /[\u4e00-\u9fff]/;

const KNOWN_CHINESE_FONT_RE =
  /(?:microsoft\s*(?:yahei|jhenghei)|simsun|nsimsun|simhei|fangsong|kaiti|dengxian|youyuan|pingfang|hiragino\s*sans\s*gb|source\s*han\s*(?:sans|serif|mono)|noto\s*(?:sans|serif)\s*(?:sc|tc|hk|cjk)|lxgw|wenkai|harmonyos\s*sans|misans|alibaba\s*puhuiti|puhuiti|sarasa|zhuque|opposans|smiley\s*sans|stsong|stheiti|stkaiti|stfangsong|stxihei|stzhongsong|fzlth|fzyaoti|fzshu|hanyi|zcool|gen\s*jyuu|gen\s*shin|maple\s*mono.*cn|jetbrains.*cn|\bcjk\b|\bsc\b|\bhans\b)/i;

/**
 * Checks whether a local font family name matches the given UI language.
 */
export function isLanguageMatchedFont(fontName: string, language: UiLanguage): boolean {
  const trimmed = fontName.trim();
  if (!trimmed) return false;

  if (language === "zh-CN") {
    return CJK_CHAR_RE.test(trimmed) || KNOWN_CHINESE_FONT_RE.test(trimmed);
  }

  return false;
}

/**
 * Sorts installed fonts so that fonts matching the active UI language
 * are always listed first, followed by all other installed fonts.
 */
export function sortFontsByLanguage(fonts: string[], language: UiLanguage): string[] {
  const matched: string[] = [];
  const others: string[] = [];

  for (const font of fonts) {
    if (isLanguageMatchedFont(font, language)) {
      matched.push(font);
    } else {
      others.push(font);
    }
  }

  const compare = (a: string, b: string) => a.localeCompare(b, language);
  matched.sort(compare);
  others.sort(compare);

  return [...matched, ...others];
}
