import { parseLrc, type ParsedLyrics } from "@/features/local-music/utils/lrc-parser";

export const layers = ["原", "译", "音"] as const;
export type Layer = (typeof layers)[number];

export function parseLayers(original = "", translation = "", romanization = "") {
  return { 原: parseLrc(original), 译: parseLrc(translation), 音: parseLrc(romanization) };
}

export function visibleLyrics(data: Record<Layer, ParsedLyrics>, selected: Layer[]) {
  const available = layers.filter((key) => data[key].lines.length > 0);
  const active = available.filter((key) => selected.includes(key));
  if (!active.length && available.length) active.push(available[0]);
  const base = data[active[0] ?? "原"];
  const lines = base.lines.map((line) => ({ ...line, extra: [] as string[] }));
  for (const key of active.slice(1)) {
    let cursor = 0;
    for (const [index, line] of data[key].lines.entries()) {
      if (!base.synced || line.timeSec === null) {
        lines[index]?.extra.push(line.text);
        continue;
      }
      const time = line.timeSec;
      const distance = (i: number) => Math.abs((lines[i]?.timeSec ?? Infinity) - time);
      while (cursor + 1 < lines.length && distance(cursor + 1) <= distance(cursor)) cursor++;
      if (distance(cursor) <= 0.35) lines[cursor].extra.push(line.text);
    }
  }
  return { available, active, lines, synced: base.synced };
}
