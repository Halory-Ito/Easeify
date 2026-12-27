import { useNavigate } from "@tanstack/react-router";
import { type MouseEvent, useCallback, useState } from "react";
import { toast } from "sonner";
import { useLibraryActions } from "@/features/library/hooks/use-local-library";
import { useLocalMusicImport } from "@/features/local-music/hooks/use-local-music";
import { usePlayerStore } from "@/features/player/stores/player-store";
import { useScrapeTrackMutation } from "@/features/scraper/hooks/use-metadata-scraper";
import { getEaseifyDb, type Track } from "@/lib/db/db";
import { isTauriRuntime, revealNativeFileInFolder } from "@/lib/tauri";

export interface TrackContextTarget {
  x: number;
  y: number;
  track: Track;
  index: number;
}

export function useTrackContextMenu(
  tracks: Track[],
  onPlayTrack: (index: number) => void,
  playlistId?: string,
) {
  const [target, setTarget] = useState<TrackContextTarget | null>(null);
  const navigate = useNavigate();
  const { toggleLikeTrack } = useLibraryActions();
  const { deleteLocalTrack } = useLocalMusicImport();
  const scrapeTrack = useScrapeTrackMutation();
  const setQueue = usePlayerStore((s) => s.setQueue);
  const setShowLyrics = usePlayerStore((s) => s.setShowLyrics);

  const openContextMenu = useCallback((event: MouseEvent, track: Track, index: number) => {
    event.preventDefault();
    setTarget({
      x: event.clientX,
      y: event.clientY,
      track,
      index,
    });
  }, []);

  const closeContextMenu = useCallback(() => {
    setTarget(null);
  }, []);

  const handlePlay = useCallback(
    (index: number) => {
      onPlayTrack(index);
    },
    [onPlayTrack],
  );

  const handleOpenLyrics = useCallback(
    (track: Track, index: number) => {
      const state = usePlayerStore.getState();
      const current = state.queue[state.currentIndex];
      if (current?.id !== track.id) {
        setQueue(tracks, index, playlistId);
      }
      setShowLyrics(true);
    },
    [tracks, setQueue, setShowLyrics, playlistId],
  );

  const handleScrapeTrack = useCallback(
    (track: Track) => {
      scrapeTrack.mutate(track);
    },
    [scrapeTrack],
  );

  const handleToggleLike = useCallback(
    (track: Track) => {
      void toggleLikeTrack(track);
    },
    [toggleLikeTrack],
  );

  const handleGoToArtist = useCallback(
    (track: Track) => {
      const artist = track.artists.find((item) => item.trim().length > 0)?.trim();
      if (!artist) return;
      void navigate({ to: "/artist/$name", params: { name: artist } });
    },
    [navigate],
  );

  const handleGoToAlbum = useCallback(
    (track: Track) => {
      const album = track.album.trim();
      if (!album) return;
      const artist = track.artists.find((item) => item.trim().length > 0)?.trim();
      void navigate({
        to: "/album/$name",
        params: { name: album },
        search: artist ? { artist } : {},
      });
    },
    [navigate],
  );

  const handleRevealInFolder = useCallback(async (track: Track) => {
    if (!isTauriRuntime()) {
      toast.info("「打开文件所在目录」仅在桌面端应用中支持");
      return;
    }

    const db = getEaseifyDb();
    if (!db) {
      toast.error("本地数据库不可用");
      return;
    }

    const localFile = await db.localFiles.get(track.id);
    if (!localFile?.filePath) {
      toast.error("未记录该曲目的本地文件路径，请重新扫描文件夹");
      return;
    }

    try {
      await revealNativeFileInFolder(localFile.filePath);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "无法打开文件所在目录");
    }
  }, []);

  const handleDeleteTrack = useCallback(
    async (track: Track) => {
      await deleteLocalTrack(track.id);
      toast.success(`已从音乐库移除「${track.title}」`);
    },
    [deleteLocalTrack],
  );

  return {
    target,
    openContextMenu,
    closeContextMenu,
    actions: {
      playlistId,
      onPlay: handlePlay,
      onOpenLyrics: handleOpenLyrics,
      onScrapeTrack: handleScrapeTrack,
      onToggleLike: handleToggleLike,
      onGoToArtist: handleGoToArtist,
      onGoToAlbum: handleGoToAlbum,
      onRevealInFolder: handleRevealInFolder,
      onDeleteTrack: handleDeleteTrack,
    },
  };
}
