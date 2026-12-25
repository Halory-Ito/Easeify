import type { ScrapedTrackMatch } from "./types";

const roles = /^(作词|作曲|编曲|制作人|混音|母带|录音|词|曲|Lyricist|Composer|Arranger|Producer)$/i;

export function readSongInfo(wiki: unknown, lrc = "") {
  const genres = new Set<string>();
  const credits = new Map<string, { role: string; name: string }>();
  function collect(label: string, value: string) {
    const role = label.trim().replace(/[：:]$/, "");
    const name = value.trim();
    if (!name || name === role) return;
    if (/^(曲风|风格|流派|音乐风格|歌曲风格|音乐流派|genre)$/i.test(role)) genres.add(name);
    if (roles.test(role)) credits.set(role + ":" + name, { role, name });
  }
  function visit(node: unknown, parent = "", depth = 0) {
    if (!node || typeof node !== "object" || depth > 15) return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, parent, depth + 1);
      return;
    }
    const obj = node as Record<string, unknown>;
    const ui = obj.uiElement as
      | { mainTitle?: { title?: string }; subTitle?: { title?: string } }
      | undefined;
    const labels = [
      ui?.mainTitle?.title,
      ui?.subTitle?.title,
      obj.role,
      obj.roleName,
      obj.title,
      obj.label,
      obj.name,
      obj.text,
    ].filter((x): x is string => typeof x === "string");
    const label =
      labels.find(
        (x) => roles.test(x) || /^(曲风|风格|流派|音乐风格|歌曲风格|音乐流派|genre)$/i.test(x),
      ) ??
      (typeof obj.blockCode === "string" && /SONG_(STYLE|GENRE)/.test(obj.blockCode)
        ? "曲风"
        : parent);
    for (const key of ["genre", "genres", "styles"]) {
      const values = obj[key];
      if (typeof values === "string") collect("曲风", values);
      if (Array.isArray(values))
        for (const value of values) if (typeof value === "string") collect("曲风", value);
    }
    for (const [key, value] of Object.entries(obj)) {
      if (
        typeof value === "string" &&
        ["name", "text", "title", "value", "artistName"].includes(key)
      )
        collect(label, value);
      else if (typeof value === "object") visit(value, label, depth + 1);
    }
  }
  visit(wiki);
  for (const line of lrc.split(/\r?\n/)) {
    const match = line
      .replace(/^(?:\[[^\]]+\]\s*)+/, "")
      .trim()
      .match(/^([^:：]{1,12})\s*[:：]\s*(.+)$/);
    if (match) collect(match[1], match[2]);
  }
  return { genres: [...genres], credits: [...credits.values()] };
}

export function mergeCredits(match: ScrapedTrackMatch, lrc?: string) {
  const credits = [...(match.credits ?? []), ...readSongInfo(null, lrc).credits];
  return {
    ...match,
    credits: [...new Map(credits.map((c) => [c.role + ":" + c.name, c])).values()],
  };
}
