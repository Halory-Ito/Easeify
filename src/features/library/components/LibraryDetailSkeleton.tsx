export function LibraryDetailSkeleton({ folder = false }: { folder?: boolean }) {
  return (
    <div role="status" className="space-y-6 overflow-hidden motion-safe:animate-pulse">
      <span className="sr-only">{folder ? "正在加载文件夹" : "正在加载歌单"}</span>
      <div className="h-4 w-24 rounded-[var(--radius-control)] bg-bg-interactive" />
      <div className="flex items-end gap-5">
        <div className="size-32 shrink-0 rounded-[var(--radius-media)] bg-bg-interactive" />
        <div className="flex-1 space-y-3">
          <div className="h-7 w-2/3 max-w-80 rounded-[var(--radius-control)] bg-bg-interactive" />
          <div className="h-4 w-1/3 max-w-40 rounded-[var(--radius-control)] bg-bg-interactive" />
        </div>
      </div>
      <div className={folder ? "media-grid" : "space-y-3"}>
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className={
              folder
                ? "aspect-square rounded-[var(--radius-media)] bg-bg-interactive"
                : "h-12 rounded-[var(--radius-surface)] bg-bg-interactive"
            }
          />
        ))}
      </div>
    </div>
  );
}
