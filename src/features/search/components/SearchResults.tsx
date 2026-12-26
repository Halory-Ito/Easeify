import type { RefObject } from "react";
import { VirtualTrackList } from "@/components/VirtualTrackList";
import { Button } from "@/components/ui/Button";
import type { SearchTrackItem } from "../hooks/use-music-search";

export interface SearchResultsProps {
  items: SearchTrackItem[];
  mode: "online" | "local";
  keyword: string;
  scrollRef: RefObject<HTMLElement | null>;
  loading?: boolean;
  error?: string | null;
  hasMore?: boolean;
  loadingMore?: boolean;
  onRetry?: () => void;
  onLoadMore?: () => void;
}

export function SearchResults({
  items,
  mode,
  keyword,
  scrollRef,
  loading = false,
  error = null,
  hasMore = false,
  loadingMore = false,
  onRetry,
  onLoadMore,
}: SearchResultsProps) {
  if (!keyword) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center">
        <p className="text-[0.9375rem] font-bold text-text-base">
          {mode === "online" ? "搜索网易云在线曲库" : "搜索本地音乐库"}
        </p>
        <p className="mt-1 text-[0.8125rem] text-text-muted">
          输入歌名、艺术家或专辑名称即可开始搜索并直接播放。
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="h-14 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive/60"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <p className="text-[0.875rem] text-text-secondary">{error}</p>
        {onRetry ? (
          <Button variant="darkPill" onClick={onRetry}>
            重试
          </Button>
        ) : null}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center">
        <p className="text-[0.9375rem] font-bold text-text-base">未找到相关歌曲</p>
        <p className="mt-1 text-[0.8125rem] text-text-muted">
          换个关键词试试，或切换到{mode === "online" ? "本地曲库" : "在线音源"}查找。
        </p>
      </div>
    );
  }

  return (
    <VirtualTrackList
      items={items}
      scope={mode}
      queueKey={`search:${mode}:${keyword}`}
      scrollRef={scrollRef}
      hasMore={hasMore}
      loadingMore={loadingMore}
      onLoadMore={onLoadMore}
    />
  );
}
