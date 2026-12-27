import type { LikedEntityKind, LikedEntityRecord, TrackSource } from "@/lib/db/db";

export interface LikedEntityInput {
  kind: LikedEntityKind;
  source: TrackSource;
  name: string;
  artist?: string;
  providerId?: string;
  coverUrl?: string;
  coverTrackId?: string;
}

export function buildLikedEntityKey(
  input: Pick<LikedEntityInput, "kind" | "source" | "name" | "artist" | "providerId">,
): string {
  if (input.source === "netease" && input.providerId?.trim()) {
    return `${input.kind}:netease:${input.providerId.trim()}`;
  }
  const normalizedName = input.name.trim().toLowerCase();
  if (input.kind === "album") {
    const normalizedArtist = input.artist?.trim().toLowerCase() ?? "";
    return normalizedArtist
      ? `album:local:${normalizedName}::${normalizedArtist}`
      : `album:local:${normalizedName}`;
  }
  return `artist:local:${normalizedName}`;
}

export function filterLikedEntities(
  entities: readonly LikedEntityRecord[],
  keyword: string,
): LikedEntityRecord[] {
  const query = keyword.trim().toLowerCase();
  if (!query) return [...entities];
  return entities.filter((item) =>
    `${item.name} ${item.artist ?? ""}`.toLowerCase().includes(query),
  );
}
