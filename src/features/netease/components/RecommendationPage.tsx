import { LikeTrackButton } from "@/components/LikeTrackButton";
import { TrackSourceIcon } from "@/components/TrackSourceIcon";
import { useLibraryActions, useLikedTrackIds } from "@/features/library/hooks/use-local-library";
import { trackDragProps } from "@/features/library/utils/track-drag";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Download, Import, ListPlus, Pause, Play } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PickPlaylistDialog } from "@/features/library/components/PickPlaylistDialog";
import { useImportPlaylist } from "@/features/library/hooks/use-import-playlist";
import { useLibrarySession } from "@/features/library/hooks/use-library-session";
import { DAILY_RECOMMEND_SOURCE } from "@/features/library/utils/playlist-id";
import { TrackContextMenu } from "@/features/local-music/components/TrackContextMenu";
import { TrackCover } from "@/features/local-music/components/TrackCover";
import { useTrackContextMenu } from "@/features/local-music/hooks/use-track-context-menu";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import { useAudioSourceSettings } from "@/features/settings/hooks/use-audio-source";
import type { Track } from "@/lib/db/db";
import type { NeteaseTrackDTO } from "@/lib/netease";
import { cn, formatDuration } from "@/lib/utils";
import { getDownloadableNeteaseId, openDownloadDialog } from "../hooks/use-download-dialog";
import { useHomeRecommendations, useMatchedTracks } from "../hooks/use-home-recommendations";
import { resolvePlayableTrack } from "../utils/online-track";
import { RecommendationCover, recommendations } from "./RecommendationCover";

function Songs({
  tracks,
  playlistKey,
  playableEntries,
  onPlayIndex,
}: {
  tracks: NeteaseTrackDTO[];
  playlistKey: string;
  playableEntries: Array<{ track: Track; isLocalMatch: boolean }>;
  onPlayIndex: (index: number) => void;
}) {
  const currentTrack = usePlayerStore(selectCurrentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const likedIds = useLikedTrackIds();
  const { toggleLikeTrack } = useLibraryActions();
  const [pickingTrack, setPickingTrack] = useState<Track | null>(null);

  const playableTracks = useMemo(
    () => playableEntries.map((entry) => entry.track),
    [playableEntries],
  );
  const trackMenu = useTrackContextMenu(playableTracks, onPlayIndex, playlistKey);

  if (!tracks.length) {
    return <p className="empty-state w-full flex-1 text-sm text-text-muted">暂无推荐歌曲</p>;
  }

  return (
    <>
      <TooltipProvider>
        <ol className="@container space-y-1">
          {playableEntries.map(({ track, isLocalMatch }, index) => {
            const isActive = currentTrack?.id === track.id;
            return (
              <li
                key={`${track.id}-${index}`}
                {...trackDragProps(track)}
                onContextMenu={(event) => trackMenu.openContextMenu(event, track, index)}
                className={cn(
                  "group flex items-center gap-2 rounded-[var(--radius-control)] pr-2 transition-colors hover:bg-bg-interactive",
                  isActive && "bg-bg-interactive/80",
                )}
              >
                <Button
                  className="flex h-auto min-w-0 flex-1 items-center justify-start gap-3 bg-transparent px-3 py-2 text-left text-sm font-normal text-text-base hover:bg-transparent"
                  aria-label={isActive && isPlaying ? `暂停 ${track.title}` : `播放 ${track.title}`}
                  onClick={() => onPlayIndex(index)}
                >
                  <span className="flex w-5 shrink-0 items-center justify-center">
                    {isActive && isPlaying ? (
                      <Pause className="size-4 fill-brand text-brand" />
                    ) : (
                      <>
                        <span
                          className={cn(
                            "text-xs tabular-nums group-hover:hidden",
                            isActive ? "font-bold text-brand" : "text-text-muted",
                          )}
                        >
                          {index + 1}
                        </span>
                        <Play className="hidden size-4 fill-current text-text-base group-hover:block" />
                      </>
                    )}
                  </span>

                  <TrackCover
                    trackId={isLocalMatch ? track.id : undefined}
                    remoteCoverUrl={track.coverUrl}
                    alt=""
                    className="size-10 shrink-0 rounded-[var(--radius-media)]"
                  />

                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "truncate font-medium",
                          isActive ? "font-bold text-brand" : "text-text-base",
                        )}
                      >
                        {track.title}
                      </span>
                      <TrackSourceIcon local={isLocalMatch} />
                    </span>
                    <span className="block truncate text-xs text-text-muted">
                      {track.artists.join(" / ")}
                      {track.album ? ` · ${track.album}` : ""}
                    </span>
                  </span>

                  <span className="hidden shrink-0 text-xs tabular-nums text-text-muted @md:block">
                    {formatDuration(track.durationSec)}
                  </span>
                </Button>

                <div className="flex shrink-0 items-center gap-0.5">
                  <LikeTrackButton
                    liked={likedIds.has(track.id)}
                    trackTitle={track.title}
                    onToggle={() => void toggleLikeTrack(track)}
                    className={cn(
                      !likedIds.has(track.id) &&
                        "opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100",
                    )}
                  />

                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    {getDownloadableNeteaseId(track) ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="icon"
                            aria-label={`下载 ${track.title}`}
                            onClick={() => openDownloadDialog(track)}
                            className="h-8 w-8"
                          >
                            <Download className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>下载歌曲</TooltipContent>
                      </Tooltip>
                    ) : null}

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="icon"
                          aria-label={`添加 ${track.title} 到歌单`}
                          onClick={() => setPickingTrack(track)}
                          className="h-8 w-8"
                        >
                          <ListPlus className="size-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>添加到歌单</TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </TooltipProvider>

      <TrackContextMenu
        target={trackMenu.target}
        currentTrackId={currentTrack?.id ?? null}
        isPlaying={isPlaying}
        onClose={trackMenu.closeContextMenu}
        {...trackMenu.actions}
      />

      <PickPlaylistDialog track={pickingTrack} onClose={() => setPickingTrack(null)} />
    </>
  );
}

export function RecommendationPage({ kind }: { kind: keyof typeof recommendations }) {
  const { query, configured, ready } = useHomeRecommendations();
  const { playlists } = useLibrarySession();
  const matched = useMatchedTracks();
  const { settings: audioSource } = useAudioSourceSettings();
  const currentTrack = usePlayerStore(selectCurrentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const setQueue = usePlayerStore((s) => s.setQueue);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const importPlaylist = useImportPlaylist(
    () => undefined,
    () => undefined,
  );
  const dailyImported =
    kind === "daily" && playlists.some((playlist) => playlist.sourceId === DAILY_RECOMMEND_SOURCE);

  const tracks = query.data?.[kind];
  const setup = ready && (!configured || query.data === null);
  const playlistKey = `netease-rec:${kind}`;

  const playableEntries = useMemo(
    () => (tracks ?? []).map((dto) => resolvePlayableTrack(dto, matched, audioSource.preferLocal)),
    [tracks, matched, audioSource.preferLocal],
  );

  const handlePlayIndex = (index: number) => {
    const entry = playableEntries[index];
    if (!entry) return;
    if (
      currentTrack?.id === entry.track.id &&
      usePlayerStore.getState().playlistId === playlistKey
    ) {
      if (isPlaying) {
        audioEngine.pause();
      } else {
        audioEngine.play();
      }
      togglePlay();
      return;
    }
    setQueue(
      playableEntries.map((item) => item.track),
      index,
      playlistKey,
    );
  };

  return (
    <div
      className={tracks?.length === 0 ? "flex min-h-full flex-col items-start gap-6" : "space-y-6"}
    >
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm text-text-muted hover:text-text-base"
      >
        <ArrowLeft className="size-4" />
        返回首页
      </Link>
      <header className="flex flex-wrap items-end gap-5">
        <div className="size-32 shrink-0">
          <RecommendationCover kind={kind} url={tracks?.[0]?.coverUrl} />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs text-text-secondary">网易云音乐</p>
          <h1 className="font-[family-name:var(--font-title)] text-2xl font-bold text-text-bright">
            {recommendations[kind].label}
          </h1>
          {tracks && <p className="text-sm text-text-muted">{tracks.length} 首歌曲</p>}
        </div>
        {playableEntries.length > 0 ? (
          <TooltipProvider>
            <div className="flex shrink-0 items-center gap-2">
              {kind === "daily" ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="icon"
                      aria-label={dailyImported ? "每日推荐已导入" : "导入为歌单"}
                      disabled={dailyImported || importPlaylist.isPending}
                      onClick={() =>
                        importPlaylist.mutate([DAILY_RECOMMEND_SOURCE], {
                          onError: (err) => toast.error(err.message),
                        })
                      }
                    >
                      <Import className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{dailyImported ? "每日推荐已导入" : "导入为歌单"}</TooltipContent>
                </Tooltip>
              ) : null}

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="icon" aria-label="播放全部" onClick={() => handlePlayIndex(0)}>
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>播放全部</TooltipContent>
              </Tooltip>
            </div>
          </TooltipProvider>
        ) : null}
      </header>
      {setup ? (
        <Link to="/settings" className="text-sm text-brand">
          前往设置配置网易云 Cookie
        </Link>
      ) : !ready || query.isPending ? (
        <div className="h-32 w-full animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive" />
      ) : tracks ? (
        <Songs
          tracks={tracks}
          playlistKey={playlistKey}
          playableEntries={playableEntries}
          onPlayIndex={handlePlayIndex}
        />
      ) : (
        <Button onClick={() => void query.refetch()} disabled={query.isFetching}>
          加载失败，点击重试
        </Button>
      )}
    </div>
  );
}
