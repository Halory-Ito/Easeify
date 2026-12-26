import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Track } from "@/lib/db/db";
import { formatDuration } from "@/lib/utils";
import { useTrackMatch } from "../hooks/use-scrape-actions";

export function TrackMatchDialog({ track, onClose }: { track: Track; onClose: () => void }) {
  const { keyword, setKeyword, search, select } = useTrackMatch(track, onClose);
  const info = track.onlineMatch;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogTitle>歌曲资料与匹配</DialogTitle>
        <DialogDescription>
          {track.title} · {track.artists.join(" / ")}。选择候选将更新在线关联，保留已有歌词和封面。
        </DialogDescription>
        {info && (
          <div className="space-y-1 text-sm text-text-secondary">
            <p>
              网易云 ID {info.providerId} · {info.title} · {info.album}
            </p>
            {info.aliases?.length ? <p>别名　{info.aliases.join(" / ")}</p> : null}
            {info.translations?.length ? <p>译名　{info.translations.join(" / ")}</p> : null}
            {info.publishTime ? (
              <p>发行　{new Date(info.publishTime).toLocaleDateString("zh-CN")}</p>
            ) : null}
            {info.genres?.length ? <p>流派　{info.genres.join(" / ")}</p> : null}
            {info.credits?.map((c) => (
              <p key={c.role + ":" + c.name}>
                {c.role}　{c.name}
              </p>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <Input
            aria-label="歌曲搜索关键词"
            value={keyword}
            onChange={(event) => {
              setKeyword(event.target.value);
              search.reset();
            }}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.nativeEvent.isComposing &&
                keyword.trim() &&
                !search.isPending
              )
                search.mutate();
            }}
          />
          <Button
            variant="brandPill"
            disabled={!keyword.trim() || search.isPending || select.isPending}
            onClick={() => search.mutate()}
          >
            {search.isPending ? <LoadingIndicator label="搜索中" /> : "搜索"}
          </Button>
        </div>
        {search.isError && (
          <p role="alert" className="text-sm text-negative">
            搜索失败，请重试
          </p>
        )}
        {search.data?.length === 0 && (
          <p className="empty-state text-sm text-text-muted">未找到候选，请调整关键词</p>
        )}
        {search.data?.map((song) => (
          <Button
            key={song.providerId}
            className="flex-col items-start text-left"
            disabled={select.isPending}
            onClick={() => select.mutate(song.providerId)}
          >
            <span>
              {song.title} · {song.artists.join(" / ")}
            </span>
            <span className="text-xs text-text-muted">
              {song.album} · {formatDuration(song.durationSec)} · ID {song.providerId}
            </span>
          </Button>
        ))}
      </DialogContent>
    </Dialog>
  );
}
