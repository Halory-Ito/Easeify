import { QualityBadge } from "@/features/local-music/components/QualityBadge";
import { cloudQuality } from "@/features/netease/utils/online-track";
import { Check, Music2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import type { useMusicCloud } from "../hooks/use-music-cloud";

export function MusicCloudPicker({
  cloud,
  value,
  onChange,
}: {
  cloud: ReturnType<typeof useMusicCloud>;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { query, action, songs, configured } = cloud;
  if (!configured)
    return <p className="text-sm text-text-secondary">请先在设置中配置网易云音乐 Cookie。</p>;
  if (query.isPending) return <LoadingIndicator label="正在加载音乐云盘" />;
  const selected = new Set(value);
  return (
    <div className="max-h-[44vh] space-y-1 overflow-y-auto p-1">
      {songs.size > 0 ? (
        <Button
          disabled={action.isPending}
          onClick={() => onChange(value.length === songs.size ? [] : [...songs.keys()])}
        >
          {value.length === songs.size ? "取消全选" : "全选已加载歌曲"}
        </Button>
      ) : (
        !query.isError && (
          <p className="empty-state text-sm text-text-secondary">音乐云盘暂无歌曲</p>
        )
      )}
      {[...songs.values()].map((song) => (
        <Button
          key={song.id}
          disabled={action.isPending}
          aria-pressed={selected.has(song.id)}
          onClick={() =>
            onChange(
              selected.has(song.id) ? value.filter((id) => id !== song.id) : [...value, song.id],
            )
          }
          className="w-full justify-start gap-3 rounded-[var(--radius-surface)] bg-transparent px-2 text-left aria-pressed:bg-bg-selected aria-pressed:hover:bg-bg-selected"
        >
          {song.coverUrl ? (
            <img
              alt=""
              src={song.coverUrl}
              loading="lazy"
              className="size-10 rounded-[var(--radius-media)] object-cover"
            />
          ) : (
            <Music2 className="size-10 p-2" />
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate">{song.title}</span>
            <span className="block truncate text-xs font-normal text-text-secondary">
              {song.artists.join(" / ")}
            </span>
          </span>
          <QualityBadge quality={cloudQuality(song.cloudFile)} />
          {selected.has(song.id) && <Check className="size-4 text-brand" />}
        </Button>
      ))}
      {query.isError && (
        <p role="alert" className="text-sm text-negative">
          云盘加载失败，请检查网络和登录状态。
        </p>
      )}
      {(query.hasNextPage || query.isError) && (
        <Button
          disabled={query.isFetching || action.isPending}
          onClick={() =>
            void (query.isError && !query.isFetchNextPageError
              ? query.refetch()
              : query.fetchNextPage())
          }
        >
          {query.isFetching ? (
            <LoadingIndicator label="加载中" />
          ) : query.isError ? (
            "重试"
          ) : (
            "加载更多"
          )}
        </Button>
      )}
    </div>
  );
}
