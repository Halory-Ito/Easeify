export const DAILY_RECOMMEND_SOURCE = "daily-recommend";
export const PRIVATE_RADAR_PLAYLIST_ID = "3136952023";

export type ImportPlaylistTarget = { kind: "playlist"; playlistId: string } | { kind: "daily" };

const VALID_ID = /^[1-9]\d{0,18}$/;
const NETEASE_LINK = /https?:\/\/(?:y\.)?music\.163\.com\/[^\s]+/i;

export function parseImportPlaylistTarget(input: string): ImportPlaylistTarget | null {
  const value = input.trim();
  if (!value) return null;
  if (value === DAILY_RECOMMEND_SOURCE) return { kind: "daily" };
  if (VALID_ID.test(value)) return { kind: "playlist", playlistId: value };

  const link = value.match(NETEASE_LINK)?.[0];
  if (!link) return null;

  let url: URL;
  try {
    url = new URL(link.replace("/#/", "/"));
  } catch {
    return null;
  }

  if (/^\/(?:m\/)?discover\/recommend\/taste\/?$/i.test(url.pathname)) {
    return { kind: "daily" };
  }

  const match = url.pathname.match(/^\/(?:m\/)?playlist(?:\/(\d+))?\/?$/);
  if (!match) return null;
  const id = match[1] ?? url.searchParams.get("id");
  return id && VALID_ID.test(id) ? { kind: "playlist", playlistId: id } : null;
}

export function playlistIdFromInput(input: string): string | null {
  const target = parseImportPlaylistTarget(input);
  return target?.kind === "playlist" ? target.playlistId : null;
}
