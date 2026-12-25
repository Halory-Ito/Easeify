import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export interface NeteaseTrackDTO {
  id: string;
  title: string;
  artists: string[];
  album: string;
  coverUrl?: string;
  durationSec: number;
}

export interface NeteasePlaylistDTO {
  id: string;
  name: string;
  description?: string;
  coverUrl?: string;
  tracks: NeteaseTrackDTO[];
}

const searchInputSchema = z.object({
  keyword: z.string().trim().min(1),
  limit: z.number().int().min(1).max(50).default(20),
  offset: z.number().int().min(0).default(0),
});

const trackUrlInputSchema = z.object({
  trackId: z.string().min(1),
});

const playlistInputSchema = z.object({
  playlistId: z.string().min(1),
});

export const searchNeteaseFn = createServerFn({ method: "GET" })
  .validator((input: unknown) => searchInputSchema.parse(input))
  .handler(async (): Promise<{ tracks: NeteaseTrackDTO[]; total: number }> => {
    // TODO: Wire up NetEase Cloud Music search API via server proxy.
    return { tracks: [], total: 0 };
  });

export const getNeteaseTrackUrlFn = createServerFn({ method: "GET" })
  .validator((input: unknown) => trackUrlInputSchema.parse(input))
  .handler(async (): Promise<{ url: string | null }> => {
    // TODO: Resolve playable NetEase track URL on the server to bypass Referer/CORS.
    return { url: null };
  });

export const getNeteasePlaylistFn = createServerFn({ method: "GET" })
  .validator((input: unknown) => playlistInputSchema.parse(input))
  .handler(async (): Promise<NeteasePlaylistDTO | null> => {
    // TODO: Fetch NetEase playlist metadata & track list.
    return null;
  });
