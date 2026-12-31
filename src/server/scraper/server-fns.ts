import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type {
  ScrapedAlbumProfile,
  ScrapedArtistProfile,
  ScrapedTrackMatch,
  ScrapedTrackMetadata,
  ScraperProviderId,
  ScraperProviderMeta,
} from "@/lib/scraper/types";

const providerSchema = z.enum(["netease"]).optional();

const searchTracksInputSchema = z.object({
  title: z.string().trim().min(1),
  artists: z.array(z.string()).optional(),
  album: z.string().optional(),
  durationSec: z.number().nonnegative().optional(),
  limit: z.number().int().min(1).max(20).optional(),
  provider: providerSchema,
  cookie: z.string().optional(),
});

const scrapeTrackInputSchema = z.object({
  title: z.string().trim().min(1),
  artists: z.array(z.string()).optional(),
  album: z.string().optional(),
  durationSec: z.number().nonnegative().optional(),
  providerTrackId: z.string().trim().regex(/^\d+$/).optional(),
  provider: providerSchema,
  cookie: z.string().optional(),
});

const scrapeArtistInputSchema = z.object({
  name: z.string().trim().min(1),
  provider: providerSchema,
  cookie: z.string().optional(),
});

const scrapeAlbumInputSchema = z.object({
  name: z.string().trim().min(1),
  artist: z.string().optional(),
  provider: providerSchema,
  cookie: z.string().optional(),
});

const fetchImageInputSchema = z.object({
  url: z.string().url(),
});

export interface ScrapedImagePayload {
  mimeType: string;
  base64: string;
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export const listScraperProvidersFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<ScraperProviderMeta[]> => {
    const { listScraperProviders } = await import("@/server/scraper/registry");
    return listScraperProviders();
  },
);

export const searchScrapedTracksFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => searchTracksInputSchema.parse(input))
  .handler(async ({ data }): Promise<ScrapedTrackMatch[]> => {
    const { getScraperAdapter } = await import("@/server/scraper/registry");
    const adapter = getScraperAdapter(data.provider as ScraperProviderId | undefined);
    return adapter.searchTracks(
      {
        title: data.title,
        artists: data.artists,
        album: data.album,
        durationSec: data.durationSec,
        limit: data.limit,
      },
      { cookie: data.cookie },
    );
  });

export const scrapeTrackMetadataFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => scrapeTrackInputSchema.parse(input))
  .handler(async ({ data }): Promise<ScrapedTrackMetadata | null> => {
    const { getOrderedScraperAdapters } = await import("@/server/scraper/registry");
    const adapters = getOrderedScraperAdapters(data.provider as ScraperProviderId | undefined);

    for (const adapter of adapters) {
      let chosenMatch: ScrapedTrackMatch | undefined;

      if (data.providerTrackId) {
        chosenMatch =
          (await adapter.getTrackDetail(data.providerTrackId, { cookie: data.cookie })) ??
          undefined;
      } else if (adapter.matchTrack) {
        chosenMatch =
          (await adapter.matchTrack(
            {
              title: data.title,
              artists: data.artists,
              album: data.album,
              durationSec: data.durationSec,
            },
            { cookie: data.cookie },
          )) ?? undefined;
      } else {
        const candidates = await adapter.searchTracks(
          {
            title: data.title,
            artists: data.artists,
            album: data.album,
            durationSec: data.durationSec,
            limit: 8,
          },
          { cookie: data.cookie },
        );
        const best = candidates.find((item) => item.score >= 35);
        if (best) {
          const detail = await adapter.getTrackDetail(best.providerId, { cookie: data.cookie });
          chosenMatch = detail ? { ...detail, score: best.score } : best;
        }
      }

      if (!chosenMatch) continue;

      let lyrics = null;
      try {
        lyrics = await adapter.getTrackLyrics(chosenMatch.providerId, { cookie: data.cookie });
      } catch {
        // Still return matched cover/metadata even if lyrics fail
      }

      return {
        match: chosenMatch,
        lyrics,
      };
    }

    return null;
  });

export const scrapeArtistProfileFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => scrapeArtistInputSchema.parse(input))
  .handler(async ({ data }): Promise<ScrapedArtistProfile | null> => {
    const { getOrderedScraperAdapters } = await import("@/server/scraper/registry");
    const adapters = getOrderedScraperAdapters(data.provider as ScraperProviderId | undefined);

    for (const adapter of adapters) {
      const profile = await adapter.scrapeArtist({ name: data.name }, { cookie: data.cookie });
      if (profile) return profile;
    }

    return null;
  });

export const scrapeAlbumProfileFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => scrapeAlbumInputSchema.parse(input))
  .handler(async ({ data }): Promise<ScrapedAlbumProfile | null> => {
    const { getOrderedScraperAdapters } = await import("@/server/scraper/registry");
    const adapters = getOrderedScraperAdapters(data.provider as ScraperProviderId | undefined);

    for (const adapter of adapters) {
      const profile = await adapter.scrapeAlbum(
        { name: data.name, artist: data.artist },
        { cookie: data.cookie },
      );
      if (profile) return profile;
    }

    return null;
  });

export const fetchScraperImageFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => fetchImageInputSchema.parse(input))
  .handler(async ({ data }): Promise<ScrapedImagePayload | null> => {
    const parsed = new URL(data.url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }

    const response = await fetch(parsed.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Easeify/0.1",
      },
    });
    if (!response.ok) return null;

    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!contentType.startsWith("image/")) return null;

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      return null;
    }

    return {
      mimeType: contentType,
      base64: Buffer.from(buffer).toString("base64"),
    };
  });
