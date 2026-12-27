import { createFileRoute, Link } from "@tanstack/react-router";
import { Disc3, Heart, Music2, Search, UserRound, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LibraryDetailSkeleton } from "@/features/library/components/LibraryDetailSkeleton";
import { PickPlaylistDialog } from "@/features/library/components/PickPlaylistDialog";
import { useLibraryActions, useLikedTracks } from "@/features/library/hooks/use-local-library";
import { LikedCoverDialog } from "@/features/liked/components/LikedCoverDialog";
import { LikedEntitiesGrid } from "@/features/liked/components/LikedEntitiesGrid";
import {
  LikedHeroBanner,
  type LikedTab,
  type LikedViewMode,
} from "@/features/liked/components/LikedHeroBanner";
import { LikedTrackShowcase } from "@/features/liked/components/LikedTrackShowcase";
import { useLikedCover } from "@/features/liked/hooks/use-liked-cover";
import { useLikedEntities, useLikedEntityActions } from "@/features/liked/hooks/use-liked-entities";
import { filterLikedEntities } from "@/features/liked/utils/liked-entities";
import {
  computeLikedSummary,
  filterLikedTracks,
  getTopLikedArtists,
  type LikedSourceFilter,
} from "@/features/liked/utils/liked-tracks";
import { TrackContextMenu } from "@/features/local-music/components/TrackContextMenu";
import { useTrackContextMenu } from "@/features/local-music/hooks/use-track-context-menu";
import { BatchDownloadDialog } from "@/features/netease/components/BatchDownloadDialog";
import { filterBatchDownloadableTracks } from "@/features/netease/utils/download-track-file";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import type { Playlist, Track } from "@/lib/db/db";
import { cn } from "@/lib/utils";

const LIKED_QUEUE_KEY = "liked-songs";

const VIRTUAL_LIKED_PLAYLIST: Playlist = {
  id: LIKED_QUEUE_KEY,
  name: "我喜欢",
  source: "local",
  createdAt: 0,
  updatedAt: 0,
};

const SOURCE_FILTERS: ReadonlyArray<{ id: LikedSourceFilter; label: string }> = [
  { id: "all", label: "全部" },
  { id: "local", label: "本地" },
  { id: "online", label: "在线" },
];

export const Route = createFileRoute("/liked")({
  component: LikedTracksPage,
});

function LikedTracksPage() {
  const { tracks, storedIds, isLoading: tracksLoading } = useLikedTracks();
  const {
    artists: likedArtists,
    albums: likedAlbums,
    isLoading: entitiesLoading,
  } = useLikedEntities();
  const { toggleLikeTrack } = useLibraryActions();
  const { unlikeEntityByKey } = useLikedEntityActions();
  const {
    customCoverUrl,
    hasCustomCover,
    busy: coverBusy,
    saveCover,
    resetCover,
  } = useLikedCover();

  const currentTrack = usePlayerStore(selectCurrentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const setQueue = usePlayerStore((s) => s.setQueue);
  const togglePlay = usePlayerStore((s) => s.togglePlay);

  const [activeTab, setActiveTab] = useState<LikedTab>("tracks");
  const [viewMode, setViewMode] = useState<LikedViewMode>("cards");
  const [sourceFilter, setSourceFilter] = useState<LikedSourceFilter>("all");
  const [artistFilter, setArtistFilter] = useState<string | null>(null);
  const [keyword, setKeyword] = useState("");
  const [pickingTrack, setPickingTrack] = useState<Track | null>(null);
  const [batchDownloadOpen, setBatchDownloadOpen] = useState(false);
  const [coverDialogOpen, setCoverDialogOpen] = useState(false);

  const summary = useMemo(() => computeLikedSummary(tracks), [tracks]);
  const topArtists = useMemo(() => getTopLikedArtists(tracks, 6), [tracks]);
  const filteredTracks = useMemo(
    () =>
      filterLikedTracks(tracks, {
        source: sourceFilter,
        artist: artistFilter,
        keyword,
      }),
    [tracks, sourceFilter, artistFilter, keyword],
  );
  const filteredArtists = useMemo(
    () => filterLikedEntities(likedArtists, keyword),
    [likedArtists, keyword],
  );
  const filteredAlbums = useMemo(
    () => filterLikedEntities(likedAlbums, keyword),
    [likedAlbums, keyword],
  );
  const { downloadable: downloadableTracks } = useMemo(
    () => filterBatchDownloadableTracks(filteredTracks),
    [filteredTracks],
  );

  const handlePlayTrack = (index: number) => {
    const target = filteredTracks[index];
    if (!target) return;
    if (
      currentTrack?.id === target.id &&
      usePlayerStore.getState().playlistId === LIKED_QUEUE_KEY
    ) {
      if (isPlaying) {
        audioEngine.pause();
      } else {
        audioEngine.play();
      }
      togglePlay();
      return;
    }
    setQueue(filteredTracks, index, LIKED_QUEUE_KEY);
  };

  const handleShufflePlay = () => {
    if (filteredTracks.length === 0) return;
    const shuffled = [...filteredTracks];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setQueue(shuffled, 0, LIKED_QUEUE_KEY);
  };

  const handleToggleLike = (track: Track) => {
    void toggleLikeTrack(track, storedIds.get(track.id));
  };

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab as LikedTab);
    setKeyword("");
  };

  const trackMenu = useTrackContextMenu(filteredTracks, handlePlayTrack, LIKED_QUEUE_KEY);
  const hasTrackFilters =
    sourceFilter !== "all" || artistFilter !== null || keyword.trim().length > 0;

  if (tracksLoading || entitiesLoading) {
    return <LibraryDetailSkeleton />;
  }

  return (
    <div className="flex min-h-full flex-col gap-5 pb-4">
      <LikedHeroBanner
        tracks={tracks}
        summary={summary}
        likedArtistCount={likedArtists.length}
        likedAlbumCount={likedAlbums.length}
        downloadableCount={downloadableTracks.length}
        customCoverUrl={customCoverUrl}
        hasCustomCover={hasCustomCover}
        activeTab={activeTab}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        onPlayAll={() => {
          if (filteredTracks.length > 0) setQueue(filteredTracks, 0, LIKED_QUEUE_KEY);
        }}
        onShufflePlay={handleShufflePlay}
        onOpenBatchDownload={() => setBatchDownloadOpen(true)}
        onOpenCoverDialog={() => setCoverDialogOpen(true)}
      />

      {/* Category Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList aria-label="我喜欢的分类">
            <TabsTrigger value="tracks">
              <Music2 className="h-3.5 w-3.5" />
              <span>歌曲</span>
              <span className="opacity-75 tabular-nums">{tracks.length}</span>
            </TabsTrigger>
            <TabsTrigger value="artists">
              <UserRound className="h-3.5 w-3.5" />
              <span>艺术家</span>
              <span className="opacity-75 tabular-nums">{likedArtists.length}</span>
            </TabsTrigger>
            <TabsTrigger value="albums">
              <Disc3 className="h-3.5 w-3.5" />
              <span>专辑</span>
              <span className="opacity-75 tabular-nums">{likedAlbums.length}</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {(activeTab === "tracks" && tracks.length > 3) ||
        (activeTab === "artists" && likedArtists.length > 3) ||
        (activeTab === "albums" && likedAlbums.length > 3) ? (
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={
                activeTab === "tracks"
                  ? "筛选喜欢的歌曲..."
                  : activeTab === "artists"
                    ? "筛选喜欢的艺术家..."
                    : "筛选喜欢的专辑..."
              }
              aria-label="筛选喜欢的内容"
              className="h-8 rounded-[var(--radius-control)] bg-bg-interactive pr-8 pl-8 text-[0.8125rem] shadow-none"
            />
            {keyword ? (
              <Button
                variant="icon"
                aria-label="清空搜索"
                onClick={() => setKeyword("")}
                className="absolute top-1/2 right-1 h-6 w-6 -translate-y-1/2"
              >
                <X className="h-3 w-3" />
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Tab: Tracks */}
      {activeTab === "tracks" ? (
        tracks.length === 0 ? (
          <div className="empty-state flex-1 gap-2 rounded-[var(--radius-surface)] bg-bg-interactive/30 py-14">
            <Heart className="h-10 w-10 text-text-muted" />
            <p className="text-[1rem] font-bold text-text-base">还没有喜欢的歌曲</p>
            <p className="text-[0.8125rem] text-text-muted">
              点击播放栏或任意歌曲旁的红心图标，即可将心仪的本地或在线歌曲收藏到这里。
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Link
                to="/library/tracks"
                className="rounded-[var(--radius-control)] bg-brand px-4 py-2 text-[0.8125rem] font-bold text-on-brand transition-opacity hover:opacity-90"
              >
                浏览本地曲库
              </Link>
              <Link
                to="/search"
                className="rounded-[var(--radius-control)] bg-bg-interactive px-4 py-2 text-[0.8125rem] font-bold text-text-base transition-colors hover:bg-bg-card-elevated"
              >
                去搜索音乐
              </Link>
            </div>
          </div>
        ) : (
          <>
            {(summary.localCount > 0 && summary.onlineCount > 0) || topArtists.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {summary.localCount > 0 && summary.onlineCount > 0
                  ? SOURCE_FILTERS.map((item) => {
                      const active = sourceFilter === item.id;
                      return (
                        <Button
                          key={item.id}
                          data-state={active ? "active" : "inactive"}
                          onClick={() => setSourceFilter(item.id)}
                          className={cn(
                            "h-7 rounded-[var(--radius-control)] px-3 py-1 text-[0.75rem] font-medium shadow-none",
                            active
                              ? "bg-brand text-on-brand hover:bg-brand"
                              : "bg-bg-interactive text-text-secondary data-[state=inactive]:hover:bg-bg-card-elevated data-[state=inactive]:hover:text-text-base",
                          )}
                        >
                          {item.label}
                        </Button>
                      );
                    })
                  : null}

                {topArtists.length > 1
                  ? topArtists.map((chip) => {
                      const active = artistFilter === chip.name;
                      return (
                        <Button
                          key={chip.name}
                          data-state={active ? "active" : "inactive"}
                          onClick={() => setArtistFilter(active ? null : chip.name)}
                          className={cn(
                            "h-7 rounded-[var(--radius-control)] px-3 py-1 text-[0.75rem] font-medium shadow-none",
                            active
                              ? "bg-brand text-on-brand hover:bg-brand"
                              : "bg-bg-interactive/60 text-text-secondary data-[state=inactive]:hover:bg-bg-card-elevated data-[state=inactive]:hover:text-text-base",
                          )}
                        >
                          <span>{chip.name}</span>
                          <span className="opacity-70 tabular-nums">{chip.count}</span>
                        </Button>
                      );
                    })
                  : null}
              </div>
            ) : null}

            {filteredTracks.length === 0 ? (
              <div className="empty-state flex-1 gap-2 rounded-[var(--radius-surface)] bg-bg-interactive/30 py-12">
                <p className="text-[0.9375rem] font-bold text-text-base">没有匹配的喜欢歌曲</p>
                {hasTrackFilters ? (
                  <Button
                    variant="darkPill"
                    onClick={() => {
                      setSourceFilter("all");
                      setArtistFilter(null);
                      setKeyword("");
                    }}
                    className="mt-1 px-4 py-1.5 text-[0.8125rem]"
                  >
                    清除筛选
                  </Button>
                ) : null}
              </div>
            ) : (
              <LikedTrackShowcase
                tracks={filteredTracks}
                viewMode={viewMode}
                currentTrackId={currentTrack?.id ?? null}
                isPlaying={isPlaying}
                onPlayTrack={handlePlayTrack}
                onToggleLike={handleToggleLike}
                onPickPlaylist={setPickingTrack}
                onContextMenu={trackMenu.openContextMenu}
              />
            )}
          </>
        )
      ) : null}

      {/* Tab: Artists */}
      {activeTab === "artists" ? (
        likedArtists.length === 0 ? (
          <div className="empty-state flex-1 gap-2 rounded-[var(--radius-surface)] bg-bg-interactive/30 py-14">
            <UserRound className="h-10 w-10 text-text-muted" />
            <p className="text-[1rem] font-bold text-text-base">还没有喜欢的艺术家</p>
            <p className="text-[0.8125rem] text-text-muted">
              前往任意本地或在线艺术家详情页，点击红心即可收藏。
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Link
                to="/library/artists"
                className="rounded-[var(--radius-control)] bg-brand px-4 py-2 text-[0.8125rem] font-bold text-on-brand transition-opacity hover:opacity-90"
              >
                浏览本地艺术家
              </Link>
              <Link
                to="/search"
                search={{ type: "artists" }}
                className="rounded-[var(--radius-control)] bg-bg-interactive px-4 py-2 text-[0.8125rem] font-bold text-text-base transition-colors hover:bg-bg-card-elevated"
              >
                搜索艺术家
              </Link>
            </div>
          </div>
        ) : filteredArtists.length === 0 ? (
          <div className="empty-state flex-1 gap-2 rounded-[var(--radius-surface)] bg-bg-interactive/30 py-12">
            <p className="text-[0.9375rem] font-bold text-text-base">没有匹配的艺术家</p>
            <Button
              variant="darkPill"
              onClick={() => setKeyword("")}
              className="mt-1 px-4 py-1.5 text-[0.8125rem]"
            >
              清除筛选
            </Button>
          </div>
        ) : (
          <LikedEntitiesGrid
            kind="artist"
            items={filteredArtists}
            onUnlike={(key) => void unlikeEntityByKey(key)}
          />
        )
      ) : null}

      {/* Tab: Albums */}
      {activeTab === "albums" ? (
        likedAlbums.length === 0 ? (
          <div className="empty-state flex-1 gap-2 rounded-[var(--radius-surface)] bg-bg-interactive/30 py-14">
            <Disc3 className="h-10 w-10 text-text-muted" />
            <p className="text-[1rem] font-bold text-text-base">还没有喜欢的专辑</p>
            <p className="text-[0.8125rem] text-text-muted">
              前往任意本地或在线专辑详情页，点击红心即可收藏。
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Link
                to="/library/albums"
                className="rounded-[var(--radius-control)] bg-brand px-4 py-2 text-[0.8125rem] font-bold text-on-brand transition-opacity hover:opacity-90"
              >
                浏览本地专辑
              </Link>
              <Link
                to="/search"
                search={{ type: "albums" }}
                className="rounded-[var(--radius-control)] bg-bg-interactive px-4 py-2 text-[0.8125rem] font-bold text-text-base transition-colors hover:bg-bg-card-elevated"
              >
                搜索专辑
              </Link>
            </div>
          </div>
        ) : filteredAlbums.length === 0 ? (
          <div className="empty-state flex-1 gap-2 rounded-[var(--radius-surface)] bg-bg-interactive/30 py-12">
            <p className="text-[0.9375rem] font-bold text-text-base">没有匹配的专辑</p>
            <Button
              variant="darkPill"
              onClick={() => setKeyword("")}
              className="mt-1 px-4 py-1.5 text-[0.8125rem]"
            >
              清除筛选
            </Button>
          </div>
        ) : (
          <LikedEntitiesGrid
            kind="album"
            items={filteredAlbums}
            onUnlike={(key) => void unlikeEntityByKey(key)}
          />
        )
      ) : null}

      <TrackContextMenu
        target={trackMenu.target}
        currentTrackId={currentTrack?.id ?? null}
        isPlaying={isPlaying}
        onClose={trackMenu.closeContextMenu}
        {...trackMenu.actions}
        onToggleLike={handleToggleLike}
      />

      <PickPlaylistDialog track={pickingTrack} onClose={() => setPickingTrack(null)} />

      <BatchDownloadDialog
        open={batchDownloadOpen}
        playlist={VIRTUAL_LIKED_PLAYLIST}
        tracks={filteredTracks}
        playlistPath={["我喜欢"]}
        onClose={() => setBatchDownloadOpen(false)}
      />

      <LikedCoverDialog
        open={coverDialogOpen}
        currentCoverUrl={customCoverUrl}
        hasCustomCover={hasCustomCover}
        busy={coverBusy}
        onSave={saveCover}
        onReset={resetCover}
        onClose={() => setCoverDialogOpen(false)}
      />
    </div>
  );
}
