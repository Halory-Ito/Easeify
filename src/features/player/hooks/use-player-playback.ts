import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { resolveLocalAudioSource } from "@/features/local-music/utils/file-picker";
import { getNeteaseSession, musicCookie } from "@/features/netease/hooks/use-home-recommendations";
import {
  buildOnlineAudioQuality,
  resolveOnlineAudioLevel,
} from "@/features/netease/utils/online-track";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import {
  getActiveNeteaseCookie,
  readScraperSettings,
} from "@/features/scraper/hooks/use-scraper-settings";
import { readAudioSourceSettings } from "@/features/settings/hooks/use-audio-source";
import { getEaseifyDb } from "@/lib/db/db";
import { useQueryClient } from "@tanstack/react-query";
import { playbackOptions } from "@/features/netease/queries/netease-queries";
import { syncPlaybackSession } from "./playback-session";

/**
 * Synchronizes `usePlayerStore` track changes with `audioEngine`.
 * Resolves local audio Blobs/FileHandles from Dexie or remote URLs from NetEase.
 */
export function usePlayerPlaybackSync(): void {
  const client = useQueryClient();
  useEffect(syncPlaybackSession, []);
  const playing = usePlayerStore((s) => s.isPlaying);
  const currentTrack = usePlayerStore(selectCurrentTrack);
  const streamRevision = usePlayerStore((s) => s.streamRevision);
  const loadedTrackIdRef = useRef<string | null>(null);
  const loadedRevisionRef = useRef<number>(streamRevision);

  useEffect(() => {
    if (!currentTrack) {
      loadedTrackIdRef.current = null;
      audioEngine.stopSession();
      usePlayerStore.getState().setActiveQuality(null);
      return;
    }

    if (
      !playing ||
      (loadedTrackIdRef.current === currentTrack.id && loadedRevisionRef.current === streamRevision)
    ) {
      return;
    }

    audioEngine.stopSession();
    let cancelled = false;
    loadedTrackIdRef.current = null;

    const loadTrack = async () => {
      const store = usePlayerStore.getState();
      store.setPlaybackError(null);

      if (currentTrack.source === "local") {
        const db = getEaseifyDb();
        if (!db) return;

        const [fileRecord, coverRecord] = await Promise.all([
          db.localFiles.get(currentTrack.id),
          db.covers.get(currentTrack.id),
        ]);

        if (cancelled) return;

        if (!fileRecord) {
          store.setPlaying(false);
          store.setPlaybackError("未找到本地音频文件，请重新导入");
          return;
        }

        const resolved = await resolveLocalAudioSource(fileRecord);
        if (cancelled) {
          if (resolved?.isObjectUrl) URL.revokeObjectURL(resolved.url);
          return;
        }

        if (!resolved) {
          store.setPlaying(false);
          store.setPlaybackError("未获得本地文件读取权限，无法播放");
          return;
        }

        const coverUrl = coverRecord?.blob ? URL.createObjectURL(coverRecord.blob) : undefined;
        loadedTrackIdRef.current = currentTrack.id;
        loadedRevisionRef.current = streamRevision;
        store.setActiveQuality(currentTrack.audioQuality ?? null);
        audioEngine.loadAndPlay(resolved.url, currentTrack, {
          isObjectUrl: resolved.isObjectUrl,
          coverUrl,
          isCoverObjectUrl: Boolean(coverUrl),
        });

        return;
      }

      const { quality } = readAudioSourceSettings();
      const cookie = musicCookie(getActiveNeteaseCookie(readScraperSettings()));
      const resolved = await client.fetchQuery(
        playbackOptions(currentTrack.sourceId, quality, {
          cookie,
          sessionId: getNeteaseSession(cookie).id,
        }),
      );
      if (cancelled) return;
      if (!resolved.url) {
        store.setPlaying(false);
        store.setActiveQuality(null);
        store.setPlaybackError(
          cookie ? "当前网易云音源暂不可用" : "该曲目需配置网易云 Cookie 或暂无播放版权",
        );
        return;
      }
      if (resolved.isTrial) {
        toast.info("当前播放的是网易云试听片段", { id: "netease-trial-notice" });
      }
      loadedTrackIdRef.current = currentTrack.id;
      loadedRevisionRef.current = streamRevision;
      store.setActiveQuality(
        buildOnlineAudioQuality(resolved) ?? null,
        resolveOnlineAudioLevel(resolved),
      );
      audioEngine.loadAndPlay(resolved.url, currentTrack);
    };

    void loadTrack().catch(() => {
      if (cancelled) return;
      usePlayerStore.setState({
        isPlaying: false,
        playbackError: "加载歌曲失败，请检查文件或网络后重试",
      });
    });

    return () => {
      cancelled = true;
    };
  }, [currentTrack, playing, streamRevision, client]);
}
