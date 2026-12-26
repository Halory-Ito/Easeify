import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { type FormEvent, useCallback, useRef } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PagedCardGrid } from "@/components/VirtualCardGrid";
import { AlbumCard, ArtistCard } from "@/features/catalog/components/CatalogGrids";
import { OnlineEntityDetail } from "@/features/search/components/OnlineEntityDetail";
import {
  OnlineAlbumSearchGrid,
  OnlineArtistSearchGrid,
} from "@/features/search/components/OnlineSearchGrids";
import { SearchResults } from "@/features/search/components/SearchResults";
import {
  SEARCH_SCOPES,
  SEARCH_TYPES,
  type SearchScope,
  type SearchType,
  useMusicSearch,
} from "@/features/search/hooks/use-music-search";
import { cn } from "@/lib/utils";

const TYPE_OPTIONS: ReadonlyArray<{ value: SearchType; label: string }> = [
  { value: "tracks", label: "单曲" },
  { value: "artists", label: "艺术家" },
  { value: "albums", label: "专辑" },
];

const searchParamsSchema = z.object({
  q: z.string().optional().catch(undefined),
  scope: z.enum(SEARCH_SCOPES).optional().catch(undefined),
  type: z.enum(SEARCH_TYPES).optional().catch(undefined),
});

export const Route = createFileRoute("/search")({
  validateSearch: (search) => searchParamsSchema.parse(search),
  component: SearchPage,
});

function SearchPage() {
  const { q, scope = "online", type = "tracks" } = Route.useSearch();
  const navigate = useNavigate({ from: "/search" });
  const onlineScrollRef = useRef<HTMLDivElement>(null);
  const localScrollRef = useRef<HTMLDivElement>(null);

  const updateSearch = useCallback(
    (patch: { q?: string; scope?: SearchScope; type?: SearchType }) => {
      const nextQ = patch.q !== undefined ? patch.q : (q ?? "");
      const nextScope = patch.scope ?? scope;
      const nextType = patch.type ?? type;
      void navigate({
        search: {
          ...(nextQ ? { q: nextQ } : {}),
          ...(nextScope !== "online" ? { scope: nextScope } : {}),
          ...(nextType !== "tracks" ? { type: nextType } : {}),
        },
        replace: true,
      });
    },
    [navigate, q, scope, type],
  );

  const syncQuery = useCallback(
    (next: string) => {
      updateSearch({ q: next });
    },
    [updateSearch],
  );

  const {
    input,
    setInput,
    keyword,
    submitNow,
    clear,
    onlineTrackItems,
    onlineTracksQuery,
    onlineArtists,
    onlineArtistsQuery,
    onlineAlbums,
    onlineAlbumsQuery,
    localTrackItems,
    localArtists,
    localAlbums,
    selectedEntity,
    setSelectedEntity,
    selectedEntityItems,
    entityDetailQuery,
  } = useMusicSearch({
    initialQuery: q ?? "",
    scope,
    type,
    onSyncQuery: syncQuery,
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submitNow();
  };

  const handleScopeChange = (nextScope: string) => {
    if (nextScope === "online" || nextScope === "local") {
      setSelectedEntity(null);
      updateSearch({ scope: nextScope });
    }
  };

  const handleTypeChange = (nextType: SearchType) => {
    setSelectedEntity(null);
    updateSearch({ type: nextType });
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-5">
      <header className="shrink-0">
        <h1 className="font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
          搜索
        </h1>
      </header>

      <Tabs value={scope} onValueChange={handleScopeChange} className="min-h-0 flex-1 gap-4">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <form onSubmit={handleSubmit} className="relative min-w-[240px] max-w-[520px] flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-text-muted"
            />
            <Input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="搜索歌曲、艺术家或专辑..."
              aria-label="搜索歌曲、艺术家或专辑"
              className="h-11 rounded-[var(--radius-control)] bg-bg-interactive pr-11 pl-11 text-[0.875rem] shadow-none"
            />
            {input ? (
              <Button
                variant="icon"
                aria-label="清空搜索"
                onClick={clear}
                className="absolute top-1/2 right-1.5 h-8 w-8 -translate-y-1/2"
              >
                <X className="h-4 w-4" />
              </Button>
            ) : null}
          </form>

          <TabsList aria-label="搜索范围" className="shrink-0">
            <TabsTrigger value="online">在线</TabsTrigger>
            <TabsTrigger value="local">本地</TabsTrigger>
          </TabsList>
        </div>

        {/* Category Filter: Tracks / Artists / Albums */}
        <div className="flex shrink-0 items-center gap-2" role="group" aria-label="筛选类型">
          {TYPE_OPTIONS.map((option) => {
            const active = type === option.value;
            return (
              <Button
                key={option.value}
                aria-pressed={active}
                onClick={() => handleTypeChange(option.value)}
                className={cn(
                  "px-4 py-1.5 text-[0.8125rem] font-medium",
                  active
                    ? "bg-brand font-bold text-on-brand hover:bg-brand"
                    : "bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base",
                )}
              >
                {option.label}
              </Button>
            );
          })}
        </div>

        <TabsContent
          ref={onlineScrollRef}
          value="online"
          className="min-h-0 flex-1 overflow-y-auto pr-1"
        >
          {selectedEntity ? (
            <OnlineEntityDetail
              entity={selectedEntity}
              items={selectedEntityItems}
              scrollRef={onlineScrollRef}
              loading={entityDetailQuery.isPending}
              error={
                entityDetailQuery.isError
                  ? entityDetailQuery.error instanceof Error
                    ? entityDetailQuery.error.message
                    : "加载曲目失败，请稍后重试"
                  : null
              }
              onBack={() => setSelectedEntity(null)}
              onRetry={() => void entityDetailQuery.refetch()}
            />
          ) : type === "tracks" ? (
            <SearchResults
              items={onlineTrackItems}
              mode="online"
              keyword={keyword}
              scrollRef={onlineScrollRef}
              loading={onlineTracksQuery.isPending && keyword.length > 0}
              error={
                onlineTracksQuery.isError
                  ? onlineTracksQuery.error instanceof Error
                    ? onlineTracksQuery.error.message
                    : "在线搜索失败，请稍后重试"
                  : null
              }
              hasMore={Boolean(onlineTracksQuery.hasNextPage)}
              loadingMore={onlineTracksQuery.isFetchingNextPage}
              onRetry={() => void onlineTracksQuery.refetch()}
              onLoadMore={() => void onlineTracksQuery.fetchNextPage()}
            />
          ) : type === "artists" ? (
            <OnlineArtistSearchGrid
              artists={onlineArtists}
              keyword={keyword}
              scrollRef={onlineScrollRef}
              loading={onlineArtistsQuery.isPending && keyword.length > 0}
              error={
                onlineArtistsQuery.isError
                  ? onlineArtistsQuery.error instanceof Error
                    ? onlineArtistsQuery.error.message
                    : "艺术家搜索失败，请稍后重试"
                  : null
              }
              hasMore={Boolean(onlineArtistsQuery.hasNextPage)}
              loadingMore={onlineArtistsQuery.isFetchingNextPage}
              onSelect={(artist) => setSelectedEntity({ kind: "artist", artist })}
              onRetry={() => void onlineArtistsQuery.refetch()}
              onLoadMore={() => void onlineArtistsQuery.fetchNextPage()}
            />
          ) : (
            <OnlineAlbumSearchGrid
              albums={onlineAlbums}
              keyword={keyword}
              scrollRef={onlineScrollRef}
              loading={onlineAlbumsQuery.isPending && keyword.length > 0}
              error={
                onlineAlbumsQuery.isError
                  ? onlineAlbumsQuery.error instanceof Error
                    ? onlineAlbumsQuery.error.message
                    : "专辑搜索失败，请稍后重试"
                  : null
              }
              hasMore={Boolean(onlineAlbumsQuery.hasNextPage)}
              loadingMore={onlineAlbumsQuery.isFetchingNextPage}
              onSelect={(album) => setSelectedEntity({ kind: "album", album })}
              onRetry={() => void onlineAlbumsQuery.refetch()}
              onLoadMore={() => void onlineAlbumsQuery.fetchNextPage()}
            />
          )}
        </TabsContent>

        <TabsContent
          ref={localScrollRef}
          value="local"
          className="min-h-0 flex-1 overflow-y-auto pr-1"
        >
          {type === "tracks" ? (
            <SearchResults
              items={localTrackItems}
              mode="local"
              keyword={keyword}
              scrollRef={localScrollRef}
            />
          ) : !keyword ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-[0.9375rem] font-bold text-text-base">
                {type === "artists" ? "搜索本地艺术家" : "搜索本地专辑"}
              </p>
              <p className="mt-1 text-[0.8125rem] text-text-muted">
                输入关键词即可快速筛选本地音乐库。
              </p>
            </div>
          ) : type === "artists" ? (
            localArtists.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="text-[0.9375rem] font-bold text-text-base">未找到相关艺术家</p>
                <p className="mt-1 text-[0.8125rem] text-text-muted">
                  换个关键词试试，或切换到在线音源查找。
                </p>
              </div>
            ) : (
              <PagedCardGrid
                key={type + keyword}
                scrollRef={localScrollRef}
                items={localArtists}
                renderItem={(item) => <ArtistCard key={item.name} artist={item} />}
              />
            )
          ) : localAlbums.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-[0.9375rem] font-bold text-text-base">未找到相关专辑</p>
              <p className="mt-1 text-[0.8125rem] text-text-muted">
                换个关键词试试，或切换到在线音源查找。
              </p>
            </div>
          ) : (
            <PagedCardGrid
              key={type + keyword}
              scrollRef={localScrollRef}
              items={localAlbums}
              renderItem={(item) => <AlbumCard key={item.name} album={item} />}
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
