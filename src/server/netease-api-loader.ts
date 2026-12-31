import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

export interface NeteaseApiBody extends Record<string, unknown> {
  code: number;
  message?: string;
  account?: { id: number };
  songs?: unknown;
  data?: { dailySongs?: unknown };
  details?: { startplay?: { code: number }; play?: { code: number } };
}

export interface NeteaseApiResponse {
  status: number;
  body: NeteaseApiBody;
  cookie?: string[];
}

export type NeteaseEndpointFn = (data?: Record<string, unknown>) => Promise<NeteaseApiResponse>;

export interface LazyNeteaseApi {
  album: NeteaseEndpointFn;
  artist_album: NeteaseEndpointFn;
  artist_desc: NeteaseEndpointFn;
  artist_detail: NeteaseEndpointFn;
  artist_top_song: NeteaseEndpointFn;
  cloudsearch: NeteaseEndpointFn;
  lyric: NeteaseEndpointFn;
  lyric_new: NeteaseEndpointFn;
  playlist_detail: NeteaseEndpointFn;
  playlist_track_all: NeteaseEndpointFn;
  recommend_songs: NeteaseEndpointFn;
  register_anonimous: NeteaseEndpointFn;
  scrobble: NeteaseEndpointFn;
  song_cloud_download: NeteaseEndpointFn;
  song_detail: NeteaseEndpointFn;
  song_music_detail: NeteaseEndpointFn;
  song_url: NeteaseEndpointFn;
  song_url_v1: NeteaseEndpointFn;
  song_wiki_summary: NeteaseEndpointFn;
  user_account: NeteaseEndpointFn;
  user_cloud: NeteaseEndpointFn;
  user_cloud_detail: NeteaseEndpointFn;
  user_detail: NeteaseEndpointFn;
  user_detail_new: NeteaseEndpointFn;
  user_level: NeteaseEndpointFn;
  user_playlist: NeteaseEndpointFn;
  [endpoint: string]: NeteaseEndpointFn | undefined;
}

type NeteaseRawModule = (
  query: Record<string, unknown>,
  request: (...args: unknown[]) => Promise<NeteaseApiResponse>,
) => Promise<NeteaseApiResponse>;

let cachedProxy: LazyNeteaseApi | null = null;

/**
 * Lazily loads individual `@neteasecloudmusicapienhanced/api` endpoint modules on demand
 * instead of eagerly `require()`-ing all 462 endpoints + Express + dotenv at once.
 */
export function getLazyNeteaseApi(): LazyNeteaseApi {
  if (cachedProxy) return cachedProxy;

  const require = createRequire(import.meta.url);
  const pkgJsonPath = require.resolve("@neteasecloudmusicapienhanced/api/package.json");
  const pkgRoot = path.dirname(pkgJsonPath);

  const anonymousTokenPath = path.resolve(os.tmpdir(), "anonymous_token");
  if (!fs.existsSync(anonymousTokenPath)) {
    fs.writeFileSync(anonymousTokenPath, "", "utf-8");
  }

  let cookieToJsonFn: ((cookie: string) => Record<string, string>) | null = null;
  let requestFn: ((...args: unknown[]) => Promise<NeteaseApiResponse>) | null = null;
  const endpointCache = new Map<string, NeteaseEndpointFn | undefined>();

  const getCookieToJson = () => {
    if (!cookieToJsonFn) {
      const util = require(path.join(pkgRoot, "util")) as {
        cookieToJson: (cookie: string) => Record<string, string>;
      };
      cookieToJsonFn = util.cookieToJson;
    }
    return cookieToJsonFn;
  };

  const getRequest = () => {
    if (!requestFn) {
      requestFn = require(path.join(pkgRoot, "util", "request")) as (
        ...args: unknown[]
      ) => Promise<NeteaseApiResponse>;
    }
    return requestFn;
  };

  const resolveEndpoint = (name: string): NeteaseEndpointFn | undefined => {
    if (name === "then" || !/^[a-z0-9_]+$/i.test(name)) return undefined;
    if (endpointCache.has(name)) return endpointCache.get(name);

    const modulePath = path.join(pkgRoot, "module", `${name}.js`);
    if (!fs.existsSync(modulePath)) {
      endpointCache.set(name, undefined);
      return undefined;
    }

    const fileModule = require(modulePath) as NeteaseRawModule;
    const wrapped: NeteaseEndpointFn = (data = {}) => {
      const cookie = typeof data.cookie === "string" ? getCookieToJson()(data.cookie) : data.cookie;
      return fileModule({ ...data, cookie }, async (...args) => getRequest()(...args));
    };

    endpointCache.set(name, wrapped);
    return wrapped;
  };

  cachedProxy = new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop !== "string") return undefined;
        return resolveEndpoint(prop);
      },
      has(_target, prop) {
        if (typeof prop !== "string") return false;
        return resolveEndpoint(prop) !== undefined;
      },
    },
  ) as LazyNeteaseApi;

  return cachedProxy;
}
