import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { Check, ListMusic } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useUserPlaylists } from "../hooks/use-user-playlists";
import { useLibrarySession } from "../hooks/use-library-session";

interface Props {
  value: readonly string[];
  disabled: boolean;
  onSelect: (id: string) => void;
}
export function UserPlaylistPicker({ value, disabled, onSelect }: Props) {
  const { query, items, configured } = useUserPlaylists();
  const { playlists } = useLibrarySession();
  const imported = new Set(playlists.map((list) => list.sourceId));
  if (!configured)
    return <p className="text-sm text-text-secondary">请先在设置中配置网易云音乐 Cookie。</p>;
  if (query.isPending)
    return (
      <LoadingIndicator label="正在加载歌单" className="w-full py-8 text-sm text-text-muted" />
    );
  return (
    <div className="max-h-[44vh] space-y-1 overflow-y-auto p-1">
      {!items.length && !query.isError && (
        <p className="empty-state text-sm text-text-secondary">暂无创建或收藏的歌单</p>
      )}
      {items.map((item) => (
        <Button
          key={item.id}
          disabled={disabled || !item.count || imported.has(item.id)}
          aria-pressed={value.includes(item.id)}
          onClick={() => onSelect(item.id)}
          className="w-full justify-start gap-3 rounded-[var(--radius-surface)] bg-transparent px-2 text-left aria-pressed:bg-bg-selected aria-pressed:hover:bg-bg-selected"
        >
          {item.cover ? (
            <img
              src={item.cover}
              alt=""
              loading="lazy"
              className="size-10 rounded-[var(--radius-media)] object-cover"
            />
          ) : (
            <ListMusic className="size-10 p-2" />
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate">{item.name}</span>
            <span className="block text-xs font-normal text-text-secondary">
              {item.collected ? "收藏" : "创建"} · {item.count} 首
            </span>
          </span>
          {imported.has(item.id) ? (
            <span className="text-xs">已导入</span>
          ) : (
            value.includes(item.id) && <Check className="size-4 shrink-0 text-brand" />
          )}
        </Button>
      ))}
      {query.isError && (
        <p role="alert" className="text-sm text-negative">
          {query.error.message.includes("登录信息")
            ? query.error.message
            : "加载失败，请检查网络或网易云登录状态"}
        </p>
      )}
      {(query.hasNextPage || query.isError) && (
        <Button
          disabled={query.isFetching || disabled}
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
