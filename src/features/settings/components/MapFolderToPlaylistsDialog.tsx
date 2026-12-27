import { Folder, FolderTree, ListMusic, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { Switch } from "@/components/ui/switch";
import { useFolderPlaylistMapping } from "@/features/local-music/hooks/use-folder-playlist-mapping";
import type { LocalFolderRecord } from "@/lib/db/db";
import { cn } from "@/lib/utils";

export interface MapFolderToPlaylistsDialogProps {
  folder: LocalFolderRecord | null;
  onClose: () => void;
}

export function MapFolderToPlaylistsDialog({ folder, onClose }: MapFolderToPlaylistsDialogProps) {
  const [includeRootFolder, setIncludeRootFolder] = useState(false);
  const { isLoading, preview, applying, applyMapping } = useFolderPlaylistMapping(
    folder,
    includeRootFolder,
  );

  useEffect(() => {
    if (folder) {
      setIncludeRootFolder(false);
    }
  }, [folder]);

  const handleConfirm = async () => {
    const result = await applyMapping();
    if (result) onClose();
  };

  const playlistCount = preview?.playlists.length ?? 0;
  const folderCount = preview?.folders.length ?? 0;

  return (
    <Dialog
      open={Boolean(folder)}
      onOpenChange={(open) => {
        if (!open && !applying) onClose();
      }}
    >
      <DialogContent aria-describedby={undefined} className="max-w-[500px]">
        <DialogHeader>
          <DialogTitle>映射子文件夹到歌单</DialogTitle>
        </DialogHeader>

        {folder ? (
          <div className="min-w-0 space-y-4">
            {/* Folder Summary */}
            <div className="flex min-w-0 items-center gap-3 rounded-[var(--radius-surface)] bg-bg-interactive/60 p-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-media)] bg-bg-card-elevated text-text-secondary">
                <Folder className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.9375rem] font-bold text-text-bright">
                  {folder.name}
                </p>
                <p className="truncate text-[0.75rem] text-text-muted">
                  {folder.dirPath ? `${folder.dirPath} · ` : ""}共 {folder.trackCount} 首歌曲
                </p>
              </div>
            </div>

            {/* Option: Include Root Folder */}
            <div className="flex items-center justify-between gap-4">
              <Label
                htmlFor="map-include-root-folder"
                className="cursor-pointer text-[0.8125rem] font-medium text-text-secondary"
              >
                保留「{folder.name}」作为顶层歌单文件夹
              </Label>
              <Switch
                id="map-include-root-folder"
                disabled={applying}
                checked={includeRootFolder}
                onCheckedChange={setIncludeRootFolder}
              />
            </div>

            {/* Preview Tree */}
            {isLoading ? (
              <LoadingIndicator
                label="正在分析目录结构"
                className="w-full py-8 text-[0.8125rem] text-text-muted"
              />
            ) : !preview || playlistCount === 0 ? (
              <div className="space-y-1 rounded-[var(--radius-surface)] bg-bg-interactive/50 px-4 py-6 text-center">
                <p className="text-[0.8125rem] font-medium text-text-secondary">
                  未检测到可映射的子文件夹
                </p>
                <p className="text-[0.75rem] text-text-muted">
                  {preview && preview.missingPathCount > 0 && !folder.dirPath
                    ? "该目录尚未记录相对路径，请先点击「重新扫描」后再映射。"
                    : preview && preview.plan.skippedRootTrackCount > 0
                      ? `当前 ${preview.plan.skippedRootTrackCount} 首歌曲位于根目录，开启上方开关可一并映射为「${folder.name}」歌单。`
                      : "请先在子文件夹中添加音频文件并完成扫描。"}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[0.75rem] text-text-muted tabular-nums">
                  <span>
                    将映射 {folderCount > 0 ? `${folderCount} 个文件夹、` : ""}
                    {playlistCount} 个歌单（共 {preview.plan.mappedTrackCount} 首）
                  </span>
                  {preview.plan.skippedRootTrackCount > 0 ? (
                    <span>跳过根目录 {preview.plan.skippedRootTrackCount} 首</span>
                  ) : null}
                </div>

                <div className="max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                  {preview.playlists.map((item) => {
                    const displayPath = [...item.folderSegments, item.name].join(" / ");
                    return (
                      <div
                        key={item.pathKey}
                        className="flex items-center justify-between gap-3 rounded-[var(--radius-surface)] bg-bg-interactive/60 px-3.5 py-2 text-[0.8125rem]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <ListMusic className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                          <span className="truncate font-medium text-text-base">{displayPath}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 text-[0.75rem] tabular-nums">
                          <span className="text-text-muted">{item.trackIds.length} 首</span>
                          <span
                            className={cn(
                              "rounded-[var(--radius-control)] px-1.5 py-[1px] text-[0.625rem] font-semibold",
                              item.exists
                                ? "bg-bg-card-elevated text-text-secondary"
                                : "bg-positive/15 text-positive",
                            )}
                          >
                            {item.exists ? "合并" : "新建"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                variant="darkPill"
                disabled={applying}
                onClick={onClose}
                className="px-5 py-2 text-[0.8125rem]"
              >
                取消
              </Button>
              <Button
                variant="brandPill"
                disabled={applying || isLoading || playlistCount === 0}
                onClick={() => void handleConfirm()}
                className="px-5 py-2 text-[0.8125rem] normal-case tracking-normal"
              >
                {applying ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    映射中
                  </>
                ) : (
                  <>
                    <FolderTree className="h-4 w-4" />
                    开始映射
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
