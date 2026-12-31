import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getActiveNeteaseCookie,
  useScraperSettings,
} from "@/features/scraper/hooks/use-scraper-settings";
import { useLibrarySession } from "@/features/library/hooks/use-library-session";
import { homeRecommendationsQueryOptions } from "../queries/netease-queries";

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
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function useNeteaseSession() {
  const { settings } = useScraperSettings();
  const cookie = musicCookie(getActiveNeteaseCookie(settings));
  const [session, setSession] = useState<{ cookie: string; id: number } | undefined>(() =>
    activeSession?.cookie === cookie ? activeSession : undefined,
  );
  useIsomorphicLayoutEffect(() => {
    setSession(getNeteaseSession(cookie));
  }, [cookie]);
  const ready = session?.cookie === cookie;
  return { cookie, ready, sessionId: ready ? session.id : null };
}

export function useHomeRecommendations() {
  const { cookie, ready, sessionId } = useNeteaseSession();
  const baseOptions = homeRecommendationsQueryOptions({ cookie, sessionId });
  const query = useQuery({
    ...baseOptions,
    enabled: ready && baseOptions.enabled,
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
