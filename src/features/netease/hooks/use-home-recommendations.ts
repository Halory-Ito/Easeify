import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useScraperSettings } from "@/features/scraper/hooks/use-scraper-settings";
import { useLibrarySession } from "@/features/library/hooks/use-library-session";
import { getFreshnessPolicy } from "@/lib/query-freshness";
import { getHomeRecommendationsFn } from "@/server/netease";
import { neteaseKeys } from "../queries/netease-queries";

export function musicCookie(raw: string) {
  const value = raw.trim().match(/(?:^|;\s*)MUSIC_U=([^;\s]+)/)?.[1] ?? raw.trim();
  return value && !/[;\s]/.test(value) && !value.startsWith("MUSIC_U=") ? "MUSIC_U=" + value : "";
}

let nextSession = 0;
let activeSession: { cookie: string; id: number } | undefined;
export function getNeteaseSession(cookie: string) {
  if (activeSession?.cookie !== cookie) activeSession = { cookie, id: ++nextSession };
  return activeSession;
}
export function useNeteaseSession() {
  const { settings } = useScraperSettings();
  const cookie = musicCookie(settings.neteaseCookie);
  const [session, setSession] = useState<{ cookie: string; id: number }>();
  useEffect(() => {
    setSession(getNeteaseSession(cookie));
  }, [cookie]);
  const ready = session?.cookie === cookie;
  return { cookie, ready, sessionId: ready ? session.id : null };
}

export function useHomeRecommendations() {
  const { cookie, ready, sessionId } = useNeteaseSession();
  const query = useQuery({
    queryKey: [...neteaseKeys.all, "home", sessionId],
    enabled: ready && Boolean(cookie),
    queryFn: () => getHomeRecommendationsFn({ data: { cookie } }),
    ...getFreshnessPolicy("SHORT"),
    retry: false,
  });
  return { query, configured: ready && !!cookie, ready };
}

export function useMatchedTracks() {
  const { localTracks } = useLibrarySession();
  return useMemo(() => {
    const matched = new Map<string, (typeof localTracks)[number]>();
    for (const track of localTracks) {
      const match = track.onlineMatch;
      if (match?.provider === "netease" && !matched.has(match.providerId))
        matched.set(match.providerId, track);
    }
    return matched;
  }, [localTracks]);
}
