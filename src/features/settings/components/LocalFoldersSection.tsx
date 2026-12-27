import { Folder, FolderTree, Plus, RefreshCw, Trash2 } from "lucide-react";
import { type ChangeEvent, type DragEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { ImportProgress } from "@/features/local-music/hooks/use-local-music";
import {
  extractDroppedFolder,
  supportsDirectoryPicker,
} from "@/features/local-music/utils/file-picker";
import type { LocalFileEntry } from "@/features/local-music/utils/parse-audio-file";
import { MapFolderToPlaylistsDialog } from "@/features/settings/components/MapFolderToPlaylistsDialog";
import type { LocalFolderRecord } from "@/lib/db/db";
import { isTauriRuntime } from "@/lib/tauri";
import { cn } from "@/lib/utils";

export interface LocalFoldersSectionProps {
  folders: LocalFolderRecord[];
  isLoading: boolean;
  progress: ImportProgress;
  onAddNativeTauriFolder: () => Promise<LocalFolderRecord | null>;
  onAddLocalFolderWithHandle?: () => Promise<LocalFolderRecord | null>;
  onAddFolderFromEntries: (
    entries: LocalFileEntry[],
    existingFolderId?: string,
    options?: { dirHandle?: FileSystemDirectoryHandle; folderName?: string },
  ) => Promise<LocalFolderRecord | null>;
  onAddFolderFromFileList: (
    fileList: FileList,
    existingFolderId?: string,
  ) => Promise<LocalFolderRecord | null>;
  onRescanFolder: (folder: LocalFolderRecord) => Promise<number>;
  onRemoveFolder: (folderId: string) => Promise<void>;
}

function formatScanTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function LocalFoldersSection({
  folders,
  isLoading,
  progress,
  onAddNativeTauriFolder,
  onAddLocalFolderWithHandle,
  onAddFolderFromEntries,
  onAddFolderFromFileList,
  onRescanFolder,
  onRemoveFolder,
}: LocalFoldersSectionProps) {
  const folderInputRef = useRef<HTMLInputElement>(null);
  const rescanTargetIdRef = useRef<string | undefined>(undefined);
  const [pendingRemove, setPendingRemove] = useState<LocalFolderRecord | null>(null);
  const [mappingFolder, setMappingFolder] = useState<LocalFolderRecord | null>(null);
  const [rescanningFolderId, setRescanningFolderId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const tauriMode = isTauriRuntime();

  useEffect(() => {
    const input = folderInputRef.current;
    if (input) {
      input.setAttribute("webkitdirectory", "");
      input.setAttribute("directory", "");
    }
  }, []);

  const handleAddFolder = async () => {
    if (tauriMode) {
      await onAddNativeTauriFolder();
      return;
    }
    if (supportsDirectoryPicker() && onAddLocalFolderWithHandle) {
      try {
        await onAddLocalFolderWithHandle();
        return;
      } catch {
        // Fall back to webkitdirectory input when showDirectoryPicker is blocked or unavailable
      }
    }
    rescanTargetIdRef.current = undefined;
    folderInputRef.current?.click();
  };

  const handleRescan = async (folder: LocalFolderRecord) => {
    if ((tauriMode && folder.dirPath) || folder.dirHandle) {
      setRescanningFolderId(folder.id);
      try {
        await onRescanFolder(folder);
      } finally {
        setRescanningFolderId(null);
      }
      return;
    }
    rescanTargetIdRef.current = folder.id;
    folderInputRef.current?.click();
  };

  const handleFolderInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    const targetFolderId = rescanTargetIdRef.current;
    rescanTargetIdRef.current = undefined;
    if (files && files.length > 0) {
      if (targetFolderId) {
        setRescanningFolderId(targetFolderId);
      }
      try {
        await onAddFolderFromFileList(files, targetFolderId);
      } finally {
        setRescanningFolderId(null);
      }
    }
    event.target.value = "";
  };

  const handleConfirmRemove = async () => {
    if (!pendingRemove) return;
    await onRemoveFolder(pendingRemove.id);
    setPendingRemove(null);
  };

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleDrop = async (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const dropped = await extractDroppedFolder(event.dataTransfer);
    if (dropped.entries.length > 0 || dropped.dirHandle || dropped.folderName) {
      await onAddFolderFromEntries(dropped.entries, undefined, {
        dirHandle: dropped.dirHandle,
        folderName: dropped.folderName,
      });
    }
  };

  return (
    <section
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "space-y-4 rounded-[8px] py-5 transition-colors",
        isDragging && "bg-brand/15 px-3",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-[0.9375rem] font-bold text-text-base">本地音乐文件夹</h2>

        <Button
          variant="darkPill"
          disabled={progress.importing}
          onClick={() => void handleAddFolder()}
          className="px-4 py-1.5 text-[0.8125rem]"
        >
          <Plus className="h-4 w-4" />
          添加文件夹
        </Button>
      </div>

      <input
        ref={folderInputRef}
        type="file"
        multiple
        onChange={handleFolderInputChange}
        className="sr-only"
      />

      {isLoading ? (
        <div className="h-12 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive/60" />
      ) : folders.length === 0 ? (
        <p className="py-2 text-center text-[0.8125rem] text-text-muted">尚未添加文件夹</p>
      ) : (
        <TooltipProvider>
          <div className="space-y-1">
            {folders.map((folder) => {
              const isFolderScanning = rescanningFolderId === folder.id;
              return (
                <div
                  key={folder.id}
                  className="group flex items-center justify-between gap-3 rounded-[var(--radius-control)] px-4 py-2 transition-colors hover:bg-bg-interactive/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Folder className="h-4 w-4 shrink-0 text-text-muted" />
                    <div className="min-w-0">
                      <p className="truncate text-[0.875rem] font-medium text-text-base">
                        {folder.name}
                      </p>
                      <p className="truncate text-[0.75rem] text-text-muted">
                        {folder.trackCount} 首 · {formatScanTime(folder.lastScannedAt)}
                        {folder.dirPath ? ` · ${folder.dirPath}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="icon"
                          aria-label={`将 ${folder.name} 的子文件夹映射到歌单`}
                          disabled={progress.importing || folder.trackCount === 0}
                          onClick={() => setMappingFolder(folder)}
                          className="h-8 w-8"
                        >
                          <FolderTree className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>将子文件夹映射到歌单</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="icon"
                          aria-label={`重新扫描 ${folder.name}`}
                          disabled={progress.importing}
                          onClick={() => void handleRescan(folder)}
                          className="h-8 w-8"
                        >
                          <RefreshCw
                            className={cn("h-3.5 w-3.5", isFolderScanning && "animate-spin")}
                          />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>重新扫描</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="icon"
                          aria-label={`移除文件夹 ${folder.name}`}
                          disabled={progress.importing}
                          onClick={() => setPendingRemove(folder)}
                          className="h-8 w-8 hover:text-negative"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>移除文件夹</TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              );
            })}
          </div>
        </TooltipProvider>
      )}

      <MapFolderToPlaylistsDialog folder={mappingFolder} onClose={() => setMappingFolder(null)} />

      <ConfirmDialog
        open={pendingRemove !== null}
        title="移除本地文件夹"
        description={`确定要移除「${pendingRemove?.name ?? ""}」吗？该文件夹关联导入的歌曲记录将从本地音乐库中移除（不会删除电脑硬盘里的原文件）。`}
        confirmLabel="移除"
        destructive
        onConfirm={handleConfirmRemove}
        onCancel={() => setPendingRemove(null)}
      />
    </section>
  );
}
