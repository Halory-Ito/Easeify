import type { AlbumScrapeQuery, TrackScrapeQuery } from "@/lib/scraper/types";

const PLACEHOLDER_ARTISTS = new Set([
  "未知艺术家",
  "未知歌手",
  "unknown",
  "unknown artist",
  "various artists",
  "v.a.",
  "va",
]);

const PLACEHOLDER_ALBUMS = new Set(["未知专辑", "unknown", "unknown album"]);

/**
 * Normalizes track / artist / album names for resilient cross-source matching
 * (NFKC folding, case-insensitive, strips punctuation & whitespace noise).
 */
export function normalizeMatchText(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u3000\s]+/g, " ")
    .replace(/[()[\]{}【】（）「」『』《》〈〉·•・\-_—–,:;!?'"`~.。，、！？]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isMeaningfulArtist(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_ARTISTS.has(trimmed.toLowerCase());
}

export function isMeaningfulAlbum(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_ALBUMS.has(trimmed.toLowerCase());
}

function tokenize(normalized: string): string[] {
  if (!normalized) return [];
  return normalized.split(" ").filter(Boolean);
}

/**
 * Computes a 0..1 similarity score between an expected string and a candidate string.
 */
export function scoreNameSimilarity(expected: string, actual: string): number {
  const a = normalizeMatchText(expected);
  const b = normalizeMatchText(actual);
  if (!a || !b) return 0;
  if (a === b) return 1;

  const aCompact = a.replace(/\s+/g, "");
  const bCompact = b.replace(/\s+/g, "");
  if (aCompact === bCompact) return 0.96;

  if (bCompact.includes(aCompact) || aCompact.includes(bCompact)) {
    const ratio =
      Math.min(aCompact.length, bCompact.length) / Math.max(aCompact.length, bCompact.length);
    return 0.65 + ratio * 0.25;
  }

  const tokensA = new Set(tokenize(a));
  const tokensB = new Set(tokenize(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? (intersection / union) * 0.75 : 0;
}

export function scoreArtistListSimilarity(
  expectedArtists: string[],
  candidateArtists: string[],
): number {
  const expected = expectedArtists.map((a) => a.trim()).filter(Boolean);
  const candidates = candidateArtists.map((a) => a.trim()).filter(Boolean);
  if (expected.length === 0 || candidates.length === 0) return 0;

  let total = 0;
  for (const target of expected) {
    let best = 0;
    for (const candidate of candidates) {
      best = Math.max(best, scoreNameSimilarity(target, candidate));
    }
    total += best;
  }
  return total / expected.length;
}

export function scoreTitleWithAliases(
  expectedTitle: string,
  candidateTitle: string,
  aliases: string[] = [],
): number {
  let best = scoreNameSimilarity(expectedTitle, candidateTitle);
  for (const alias of aliases) {
    if (!alias.trim()) continue;
    best = Math.max(best, scoreNameSimilarity(expectedTitle, alias) * 0.95);
  }
  return best;
}

export function scoreTrackCandidate(
  query: TrackScrapeQuery,
  candidate: {
    title: string;
    artists: string[];
    album: string;
    durationSec: number;
    aliases?: string[];
    translations?: string[];
  },
): number {
  const titleSim = scoreTitleWithAliases(query.title, candidate.title, [
    ...(candidate.aliases ?? []),
    ...(candidate.translations ?? []),
  ]);

  const meaningfulArtists = (query.artists ?? []).filter((a) => isMeaningfulArtist(a));
  const hasArtists = meaningfulArtists.length > 0;
  const artistSim = hasArtists
    ? scoreArtistListSimilarity(meaningfulArtists, candidate.artists)
    : 0;

  const hasAlbum = isMeaningfulAlbum(query.album);
  const albumSim = hasAlbum ? scoreNameSimilarity(query.album ?? "", candidate.album) : 0;

  const hasDuration =
    typeof query.durationSec === "number" && query.durationSec > 0 && candidate.durationSec > 0;
  let durationSim = 0;
  if (hasDuration) {
    const diff = Math.abs((query.durationSec ?? 0) - candidate.durationSec);
    if (diff <= 2) durationSim = 1;
    else if (diff <= 5) durationSim = 0.8;
    else if (diff <= 10) durationSim = 0.5;
    else if (diff <= 20) durationSim = 0.2;
  }

  let weightSum = 0.55;
  let weightedScore = titleSim * 0.55;

  if (hasArtists) {
    weightSum += 0.25;
    weightedScore += artistSim * 0.25;
  }
  if (hasAlbum) {
    weightSum += 0.1;
    weightedScore += albumSim * 0.1;
  }
  if (hasDuration) {
    weightSum += 0.1;
    weightedScore += durationSim * 0.1;
  }

  return Math.round((weightedScore / weightSum) * 100);
}

export function scoreArtistCandidate(
  expectedName: string,
  candidateName: string,
  aliases: string[] = [],
): number {
  let best = scoreNameSimilarity(expectedName, candidateName);
  for (const alias of aliases) {
    best = Math.max(best, scoreNameSimilarity(expectedName, alias) * 0.95);
  }
  return Math.round(best * 100);
}

export function scoreAlbumCandidate(
  query: AlbumScrapeQuery,
  candidateName: string,
  candidateArtists: string[] = [],
): number {
  const albumSim = scoreNameSimilarity(query.name, candidateName);
  const hasArtist = Boolean(query.artist?.trim()) && candidateArtists.length > 0;
  if (!hasArtist) {
    return Math.round(albumSim * 100);
  }

  const artistSim = scoreArtistListSimilarity([query.artist ?? ""], candidateArtists);
  return Math.round((albumSim * 0.75 + artistSim * 0.25) * 100);
}

export function pickBestCandidate<T>(
  items: T[],
  scorer: (item: T) => number,
  minScore = 35,
): { item: T; score: number } | null {
  let best: { item: T; score: number } | null = null;
  for (const item of items) {
    const score = scorer(item);
    if (score >= minScore && (!best || score > best.score)) {
      best = { item, score };
    }
  }
  return best;
}
