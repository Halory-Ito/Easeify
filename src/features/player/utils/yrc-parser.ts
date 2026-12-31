export interface YrcWord {
  startSec: number;
  endSec: number;
  text: string;
}

export interface YrcLine {
  startSec: number;
  endSec: number;
  text: string;
  words: YrcWord[];
}

export interface ParsedYrcLyrics {
  lines: YrcLine[];
}

const YRC_LINE_REGEX = /^\[(\d+),(\d+)\](.*)$/;
const YRC_WORD_REGEX = /\((\d+),(\d+)(?:,\d+)?\)([^(]*)/g;

/**
 * Parses NetEase `yrc` word-by-word karaoke lyrics.
 * Format: `[lineStartMs,lineDurationMs](wordStartMs,wordDurationMs,0)word...`
 */
export function parseYrc(rawText?: string): ParsedYrcLyrics {
  if (!rawText) return { lines: [] };
  const normalized = rawText.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return { lines: [] };

  const lines: YrcLine[] = [];
  for (const rawLine of normalized.split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("{")) continue;

    const lineMatch = YRC_LINE_REGEX.exec(trimmed);
    if (!lineMatch) continue;

    const startMs = Number(lineMatch[1]);
    const durationMs = Number(lineMatch[2]);
    const rest = lineMatch[3] ?? "";
    if (!Number.isFinite(startMs) || !Number.isFinite(durationMs)) continue;

    const words: YrcWord[] = [];
    YRC_WORD_REGEX.lastIndex = 0;
    let wordMatch = YRC_WORD_REGEX.exec(rest);
    while (wordMatch !== null) {
      const wStartMs = Number(wordMatch[1]);
      const wDurMs = Number(wordMatch[2]);
      const text = wordMatch[3] ?? "";
      if (Number.isFinite(wStartMs) && Number.isFinite(wDurMs) && text.length > 0) {
        words.push({
          startSec: wStartMs / 1000,
          endSec: (wStartMs + Math.max(0, wDurMs)) / 1000,
          text,
        });
      }
      wordMatch = YRC_WORD_REGEX.exec(rest);
    }

    const fullText = words
      .map((word) => word.text)
      .join("")
      .trim();
    if (!fullText) continue;

    lines.push({
      startSec: startMs / 1000,
      endSec: (startMs + Math.max(0, durationMs)) / 1000,
      text: fullText,
      words,
    });
  }

  lines.sort((a, b) => a.startSec - b.startSec);
  return { lines };
}

/**
 * Binary search for the active `yrc` line at `currentTimeSec`.
 */
export function findActiveYrcIndex(lines: readonly YrcLine[], currentTimeSec: number): number {
  if (lines.length === 0) return -1;

  let low = 0;
  let high = lines.length - 1;
  let result = -1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const line = lines[mid];
    if (line && line.startSec <= currentTimeSec + 0.05) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return result;
}

/**
 * Computes word-level highlight ratio (0..1) for a single word at `currentTimeSec`.
 */
export function computeYrcWordProgress(word: YrcWord, currentTimeSec: number): number {
  if (currentTimeSec <= word.startSec) return 0;
  if (currentTimeSec >= word.endSec) return 1;
  const span = word.endSec - word.startSec;
  if (span <= 0) return 1;
  return (currentTimeSec - word.startSec) / span;
}
