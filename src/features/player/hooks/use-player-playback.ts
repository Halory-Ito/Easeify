import { useEffect, useRef } from "react";
import { resolveLocalAudioSource } from "@/features/local-music/utils/file-picker";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import { getEaseifyDb } from "@/lib/db/db";
import { neteaseClient } from "@/lib/netease";
import { syncPlaybackSession } from "./playback-session";

/**
 * Synchronizes `usePlayerStore` track changes with `audioEngine`.
 * Resolves local audio Blobs/FileHandles from Dexie or remote URLs from NetEase.
 */
export function usePlayerPlaybackSync(): void {
  useEffect(syncPlaybackSession, []);
  const playing = usePlayerStore((s) => s.isPlaying);
  const currentTrack = usePlayerStore(selectCurrentTrack);
  const loadedTrackIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!currentTrack) {
      loadedTrackIdRef.current = null;
      audioEngine.pause();
      return;
    }

    if (!playing || loadedTrackIdRef.current === currentTrack.id) {
      return;
    }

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
        audioEngine.loadAndPlay(resolved.url, currentTrack, {
          isObjectUrl: resolved.isObjectUrl,
          coverUrl,
          isCoverObjectUrl: Boolean(coverUrl),
        });

        await db.playHistory.add({
          trackId: currentTrack.id,
          playedAt: Date.now(),
        });
        return;
      }

      const { url } = await neteaseClient.getTrackUrl(currentTrack.sourceId);
      if (cancelled) return;
      if (!url) {
        store.setPlaying(false);
        store.setPlaybackError("当前网易云音源暂不可用");
        return;
      }
      loadedTrackIdRef.current = currentTrack.id;
      audioEngine.loadAndPlay(url, currentTrack);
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
  }, [currentTrack, playing]);
}
