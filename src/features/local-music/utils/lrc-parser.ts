export interface LyricLine {
  /** Timestamp in seconds; `null` indicates unsynced plain lyrics */
  timeSec: number | null;
  text: string;
}

export interface ParsedLyrics {
  synced: boolean;
  lines: LyricLine[];
}

const TIMESTAMP_REGEX = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const META_TAG_REGEX = /^\[(ti|ar|al|by|offset|re|ve):.*\]$/i;

function parseTimestampToSeconds(min: string, sec: string, frac?: string): number {
  const minutes = Number(min);
  const seconds = Number(sec);
  let fraction = 0;
  if (frac) {
    if (frac.length === 1) fraction = Number(frac) / 10;
    else if (frac.length === 2) fraction = Number(frac) / 100;
    else fraction = Number(frac.slice(0, 3)) / 1000;
  }
  return minutes * 60 + seconds + fraction;
}

/**
 * Parses standard LRC text (supporting multiple timestamps per line) or falls back
 * cleanly to unsynced plain-text lyrics.
 */
export function parseLrc(rawText: string): ParsedLyrics {
  const normalized = rawText.replace(/\r\n?/g, "\n").trim();
  if (!normalized) {
    return { synced: false, lines: [] };
  }

  const timedLines: LyricLine[] = [];
  const rawLines = normalized.split("\n");

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed || META_TAG_REGEX.test(trimmed)) {
      continue;
    }

    const timestamps: number[] = [];
    TIMESTAMP_REGEX.lastIndex = 0;
    let match = TIMESTAMP_REGEX.exec(trimmed);
    while (match !== null) {
      timestamps.push(parseTimestampToSeconds(match[1], match[2], match[3]));
      match = TIMESTAMP_REGEX.exec(trimmed);
    }

    if (timestamps.length > 0) {
      const text = trimmed.replace(TIMESTAMP_REGEX, "").trim();
      if (!text) continue;
      for (const timeSec of timestamps) {
        timedLines.push({ timeSec, text });
      }
    }
  }

  if (timedLines.length > 0) {
    timedLines.sort((a, b) => (a.timeSec ?? 0) - (b.timeSec ?? 0));
    return { synced: true, lines: timedLines };
  }

  // Fallback: unsynced plain lyrics
  const plainLines: LyricLine[] = rawLines
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !META_TAG_REGEX.test(line))
    .map((text) => ({ timeSec: null, text }));

  return { synced: false, lines: plainLines };
}

/**
 * Binary search for the active lyric line at `currentTimeSec`.
 */
export function findActiveLyricIndex(lines: LyricLine[], currentTimeSec: number): number {
  if (lines.length === 0) return -1;
  if (lines[0]?.timeSec === null) return -1;

  let low = 0;
  let high = lines.length - 1;
  let result = -1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const lineTime = lines[mid]?.timeSec ?? 0;
    if (lineTime <= currentTimeSec + 0.05) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return result;
}
