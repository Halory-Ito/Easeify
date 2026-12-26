import { useVirtualizer } from "@tanstack/react-virtual";
import { Loader2 } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useGridColumns } from "./use-grid-columns";

export function VirtualCardGrid<T>({
  items,
  scrollRef,
  hasMore,
  loadingMore,
  onLoadMore,
  renderItem,
}: {
  items: T[];
  scrollRef?: RefObject<HTMLElement | null>;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  renderItem: (item: T) => ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;

  const { columns, cardStyle } = useGridColumns(containerRef);
  const rowCount = Math.ceil(items.length / columns);
  const totalRows = hasMore ? rowCount + 1 : rowCount;

  const virtualizer = useVirtualizer({
    count: totalRows,
    getScrollElement: () => scrollRef?.current ?? containerRef.current?.parentElement ?? null,
    estimateSize: () => (cardStyle === "horizontal" ? 96 : 260),
    overscan: 3,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [virtualizer, columns, cardStyle]);

  const virtualRows = virtualizer.getVirtualItems();
  const lastRowIndex = virtualRows[virtualRows.length - 1]?.index ?? -1;

  useEffect(() => {
    if (lastRowIndex >= rowCount - 1 && rowCount > 0 && hasMore && !loadingMore) {
      onLoadMoreRef.current();
    }
  }, [lastRowIndex, rowCount, hasMore, loadingMore]);

  return (
    <div
      ref={containerRef}
      className="relative w-full"
      style={{ height: `${virtualizer.getTotalSize()}px` }}
    >
      {virtualRows.map((virtualRow) => {
        const isLoaderRow = virtualRow.index >= rowCount;
        const translateY = virtualRow.start;

        if (isLoaderRow) {
          return (
            <div
              key="loader"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: `${virtualRow.size}px`,
                transform: `translateY(${translateY}px)`,
              }}
              className="flex items-center justify-center text-[0.75rem] text-text-muted"
            >
              {loadingMore ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在加载更多...
                </span>
              ) : null}
            </div>
          );
        }

        const startIdx = virtualRow.index * columns;
        const rowItems = items.slice(startIdx, startIdx + columns);

        return (
          <div
            key={virtualRow.key}
            data-index={virtualRow.index}
            ref={virtualizer.measureElement}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${translateY}px)`,
            }}
            className="pb-4"
          >
            <div
              className="grid gap-4"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {rowItems.map((item) => renderItem(item))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function PagedCardGrid<T>({
  items,
  depth,
  renderItem,
  scrollRef,
}: {
  items: T[];
  depth?: { current: number };
  renderItem: (item: T) => ReactNode;
  scrollRef?: RefObject<HTMLElement | null>;
}) {
  const [limit, setLimit] = useState(() => depth?.current ?? 30);
  const loadMore = () => {
    const next = limit + 30;
    if (depth) depth.current = next;
    setLimit(next);
  };
  return (
    <VirtualCardGrid
      items={items.slice(0, limit)}
      scrollRef={scrollRef}
      renderItem={renderItem}
      hasMore={limit < items.length}
      loadingMore={false}
      onLoadMore={loadMore}
    />
  );
}
