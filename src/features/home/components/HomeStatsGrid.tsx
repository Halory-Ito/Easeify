import { Link } from "@tanstack/react-router";
import { CirclePlay, Disc3, Headphones, Heart, ListMusic, Music2 } from "lucide-react";
import { formatListenDuration, type HomeStats } from "@/features/home/hooks/use-home-stats";

export interface HomeStatsGridProps {
  stats: HomeStats | null;
  isLoading: boolean;
}

const cardClass =
  "group block rounded-[var(--radius-surface)] bg-bg-interactive/45 p-4 transition-colors hover:bg-bg-interactive/75";
const labelClass = "flex items-center gap-2 text-[0.8125rem] font-medium text-text-secondary";
const iconClass = "size-4 shrink-0 text-text-muted transition-colors group-hover:text-brand";
const valueClass = "mt-2 text-[1.5rem] font-bold leading-tight text-text-bright tabular-nums";
const subClass = "mt-1 truncate text-[0.75rem] text-text-muted tabular-nums";

export function HomeStatsGrid({ stats, isLoading }: HomeStatsGridProps) {
  if (isLoading || !stats) {
    return (
      <section aria-label="曲库统计加载中" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-[108px] animate-pulse rounded-[var(--radius-surface)] bg-bg-interactive/45"
          />
        ))}
      </section>
    );
  }

  const duration = formatListenDuration(stats.totalListenSec);

  return (
    <section aria-label="音乐库与听歌统计" className="space-y-3">
      <h2 className="font-[family-name:var(--font-title)] text-[1.125rem] font-bold text-text-bright">
        音乐概览
      </h2>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Link to="/library/tracks" className={cardClass}>
          <div className={labelClass}>
            <Music2 className={iconClass} />
            <span>本地歌曲</span>
          </div>
          <p className={valueClass}>{stats.localTrackCount.toLocaleString("zh-CN")}</p>
          <p className={subClass}>
            {stats.losslessCount > 0
              ? `含 ${stats.losslessCount} 首无损 · ${stats.localFolderCount} 个目录`
              : `已关联 ${stats.localFolderCount} 个本地目录`}
          </p>
        </Link>

        <Link to="/library/playlists" className={cardClass}>
          <div className={labelClass}>
            <ListMusic className={iconClass} />
            <span>歌单</span>
          </div>
          <p className={valueClass}>{stats.playlistCount.toLocaleString("zh-CN")}</p>
          <p className={subClass}>
            {stats.playlistFolderCount > 0
              ? `${stats.playlistFolderCount} 个歌单文件夹`
              : "点击管理歌单"}
          </p>
        </Link>

        <Link to="/library/albums" className={cardClass}>
          <div className={labelClass}>
            <Disc3 className={iconClass} />
            <span>本地专辑</span>
          </div>
          <p className={valueClass}>{stats.albumCount.toLocaleString("zh-CN")}</p>
          <p className={subClass}>{stats.artistCount.toLocaleString("zh-CN")} 位艺术家</p>
        </Link>

        <Link to="/liked" className={cardClass}>
          <div className={labelClass}>
            <Heart className={iconClass} />
            <span>我喜欢</span>
          </div>
          <p className={valueClass}>
            {(stats.likedCount + stats.likedArtistCount + stats.likedAlbumCount).toLocaleString(
              "zh-CN",
            )}
          </p>
          <p className={subClass}>
            {stats.likedArtistCount > 0 || stats.likedAlbumCount > 0
              ? `${stats.likedCount} 首歌曲 · ${stats.likedArtistCount} 位艺术家 · ${stats.likedAlbumCount} 张专辑`
              : "已收藏歌曲"}
          </p>
        </Link>

        <Link to="/library/history" className={cardClass}>
          <div className={labelClass}>
            <CirclePlay className={iconClass} />
            <span>本地播放次数</span>
          </div>
          <p className={valueClass}>{stats.totalPlays.toLocaleString("zh-CN")}</p>
          <p className={subClass}>今日播放 {stats.todayPlays} 次</p>
        </Link>

        <Link to="/library/history" className={cardClass}>
          <div className={labelClass}>
            <Headphones className={iconClass} />
            <span>累计听歌时长</span>
          </div>
          <p className={valueClass}>
            {duration.hours > 0 ? (
              <>
                {duration.hours}
                <span className="mx-1 text-[0.875rem] font-normal text-text-secondary">小时</span>
                {duration.minutes}
                <span className="ml-1 text-[0.875rem] font-normal text-text-secondary">分</span>
              </>
            ) : (
              <>
                {duration.minutes}
                <span className="ml-1 text-[0.875rem] font-normal text-text-secondary">分钟</span>
              </>
            )}
          </p>
          <p className={subClass}>
            共听过 {stats.uniquePlayedCount.toLocaleString("zh-CN")} 首不同歌曲
          </p>
        </Link>
      </div>
    </section>
  );
}
