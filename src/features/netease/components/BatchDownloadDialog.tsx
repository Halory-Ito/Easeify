import { AlertCircle, Download, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { PlaylistCover } from "@/features/library/components/PlaylistCover";
import { formatFileSize } from "@/features/local-music/utils/audio-quality";
import { useBatchDownload } from "@/features/netease/hooks/use-batch-download";
import { DEFAULT_FOLDER_VALUE } from "@/features/netease/hooks/use-track-download";
import { DEFAULT_ONLINE_QUALITY_CHOICES } from "@/features/netease/utils/audio-levels";
import {
  FOLDER_MODES,
  type FolderMode,
  NAMING_PRESETS,
  type NamingPresetId,
} from "@/features/netease/utils/download-naming";
import type { AudioQualityTier, Playlist, Track } from "@/lib/db/db";
import type { NeteaseAudioLevel } from "@/lib/netease";
import { cn } from "@/lib/utils";

const TEMPLATE_TOKENS = [
  { token: "{title}", label: "歌名" },
  { token: "{artist}", label: "歌手" },
  { token: "{album}", label: "专辑" },
  { token: "{quality}", label: "音质" },
] as const;

const TIER_TAG_STYLES: Record<AudioQualityTier, string> = {
  "hi-res": "bg-warning/15 text-warning",
  lossless: "bg-positive/15 text-positive",
  hq: "bg-bg-interactive text-text-secondary",
  standard: "bg-bg-interactive text-text-muted",
};

export interface BatchDownloadDialogProps {
  open: boolean;
  playlist: Playlist;
  tracks: Track[];
  playlistPath: string[];
  onClose: () => void;
}

export function BatchDownloadDialog({
  open,
  playlist,
  tracks,
  playlistPath,
  onClose,
}: BatchDownloadDialogProps) {
  const {
    prefs,
    folders,
    selectedFolder,
    selectedFolderValue,
    folderMode,
    hasPlaylistPath,
    downloadableCount,
    skippedLocalCount,
    previewPath,
    progress,
    selectQuality,
    selectNamingPreset,
    setCustomTemplate,
    selectFolder,
    setFolderMode,
    setEmbedLyrics,
    setIncludeLyrics,
    startDownload,
    retryFailed,
    cancel,
  } = useBatchDownload({
    open,
    tracks,
    playlistPath,
    onComplete: onClose,
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      if (progress.downloading) cancel();
      onClose();
    }
  };

  const trackFraction =
    progress.currentPercent !== null ? Math.min(1, Math.max(0, progress.currentPercent / 100)) : 0;
  const overallPercent =
    progress.total > 0
      ? Math.min(100, Math.round(((progress.completed + trackFraction) / progress.total) * 100))
      : 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-[460px]">
        <DialogHeader>
          <DialogTitle>批量下载歌单</DialogTitle>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          {/* Playlist Summary */}
          <div className="flex min-w-0 items-center gap-3 rounded-[var(--radius-surface)] bg-bg-interactive/60 p-3">
            <PlaylistCover
              playlistId={playlist.id}
              hasCustomCover={playlist.hasCover}
              remoteCoverUrl={playlist.coverUrl}
              alt={playlist.name}
              className="h-12 w-12 shrink-0 rounded-[var(--radius-media)]"
              iconClassName="h-5 w-5"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.9375rem] font-bold text-text-bright">
                {playlist.name}
              </p>
              <p className="truncate text-[0.75rem] text-text-muted">
                可下载 {downloadableCount} 首在线歌曲
                {skippedLocalCount > 0 ? ` · 已跳过 ${skippedLocalCount} 首本地歌曲` : ""}
              </p>
            </div>
          </div>

          {/* Preferred Quality Select */}
          <div className="flex items-center justify-between gap-4">
            <Label className="text-[0.8125rem] font-medium text-text-secondary">优先音质</Label>
            <Select
              value={prefs.quality}
              disabled={progress.downloading}
              onValueChange={(value) => selectQuality(value as NeteaseAudioLevel)}
            >
              <SelectTrigger
                aria-label="选择优先下载音质"
                className="w-[220px] text-[0.8125rem] font-medium hover:bg-bg-card-elevated"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent showScrollButtons={false}>
                {DEFAULT_ONLINE_QUALITY_CHOICES.map((option) => (
                  <SelectItem key={option.level} value={option.level}>
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={cn(
                          "rounded-[var(--radius-control)] px-1.5 py-[1px] text-[0.625rem] font-semibold",
                          TIER_TAG_STYLES[option.tier],
                        )}
                      >
                        {option.badge}
                      </span>
                      <span>{option.label}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Download Path Select */}
          <div className="flex items-center justify-between gap-4">
            <Label className="text-[0.8125rem] font-medium text-text-secondary">下载路径</Label>
            <Select
              value={selectedFolderValue}
              disabled={progress.downloading}
              onValueChange={selectFolder}
            >
              <SelectTrigger
                aria-label="选择下载路径"
                className="w-[220px] text-[0.8125rem] font-medium hover:bg-bg-card-elevated"
              >
                <SelectValue placeholder="选择下载路径" />
              </SelectTrigger>
              <SelectContent showScrollButtons={false}>
                {folders.map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>
                    {folder.dirPath ? `${folder.name} (${folder.dirPath})` : folder.name}
                  </SelectItem>
                ))}
                <SelectItem value={DEFAULT_FOLDER_VALUE}>默认下载位置</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Naming Format Select */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <Label className="text-[0.8125rem] font-medium text-text-secondary">
                文件命名方式
              </Label>
              <Select
                value={prefs.namingPreset}
                disabled={progress.downloading}
                onValueChange={(value) => selectNamingPreset(value as NamingPresetId)}
              >
                <SelectTrigger
                  aria-label="选择文件命名方式"
                  className="w-[220px] text-[0.8125rem] font-medium hover:bg-bg-card-elevated"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent showScrollButtons={false}>
                  {NAMING_PRESETS.map((preset) => (
                    <SelectItem key={preset.id} value={preset.id}>
                      {preset.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {prefs.namingPreset === "custom" ? (
              <div className="space-y-2 pt-1">
                <Input
                  value={prefs.customTemplate}
                  disabled={progress.downloading}
                  onChange={(event) => setCustomTemplate(event.target.value)}
                  placeholder="例如：{artist} - {title}"
                  aria-label="自定义文件命名模板"
                  className="rounded-[var(--radius-control)] bg-bg-interactive px-3.5 text-[0.8125rem] shadow-none"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {TEMPLATE_TOKENS.map(({ token, label }) => (
                    <Button
                      key={token}
                      disabled={progress.downloading}
                      onClick={() =>
                        setCustomTemplate(
                          prefs.customTemplate ? `${prefs.customTemplate}${token}` : token,
                        )
                      }
                      className="h-auto bg-bg-interactive px-2.5 py-1 text-[0.6875rem] font-medium text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
                    >
                      {label} {token}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Folder Mode & Lyrics Switches */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-4">
              <Label
                htmlFor="batch-download-folder-mode"
                className={cn(
                  "text-[0.8125rem] font-medium text-text-secondary",
                  !selectedFolder && "opacity-50",
                )}
              >
                目录划分方式
              </Label>
              <Select
                value={folderMode}
                onValueChange={(value) => setFolderMode(value as FolderMode)}
                disabled={progress.downloading || !selectedFolder}
              >
                <SelectTrigger
                  id="batch-download-folder-mode"
                  aria-label="选择目录划分方式"
                  className="w-[220px] text-[0.8125rem] font-medium hover:bg-bg-card-elevated"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent showScrollButtons={false}>
                  {FOLDER_MODES.map((mode) => (
                    <SelectItem
                      key={mode.id}
                      value={mode.id}
                      disabled={mode.id === "playlist" && !hasPlaylistPath}
                    >
                      {mode.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-4">
              <Label
                htmlFor="batch-download-embed-lyrics"
                className="cursor-pointer text-[0.8125rem] font-medium text-text-secondary"
              >
                嵌入歌词到音频文件
              </Label>
              <Switch
                id="batch-download-embed-lyrics"
                disabled={progress.downloading}
                checked={prefs.embedLyrics}
                onCheckedChange={setEmbedLyrics}
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <Label
                htmlFor="batch-download-include-lyrics"
                className="cursor-pointer text-[0.8125rem] font-medium text-text-secondary"
              >
                同时下载歌词（.lrc）
              </Label>
              <Switch
                id="batch-download-include-lyrics"
                disabled={progress.downloading}
                checked={prefs.includeLyrics}
                onCheckedChange={setIncludeLyrics}
              />
            </div>
          </div>

          {/* Path Preview */}
          {previewPath && !progress.downloading && !progress.finished ? (
            <div className="rounded-[var(--radius-surface)] bg-bg-interactive/60 px-3.5 py-2.5 text-[0.75rem] text-text-secondary">
              <span className="text-text-muted">保存示例：</span>
              <span className="break-all font-medium text-text-base">{previewPath}</span>
            </div>
          ) : null}

          {/* Batch Progress */}
          {progress.downloading ? (
            <div className="space-y-2.5 rounded-[var(--radius-surface)] bg-bg-interactive/60 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand" />
                  <span className="truncate text-[0.8125rem] font-medium text-text-bright">
                    {progress.currentTrack?.title ?? "准备下载"}
                  </span>
                </div>
                <span className="shrink-0 text-[0.75rem] font-medium text-text-secondary tabular-nums">
                  {Math.min(progress.completed + 1, progress.total)} / {progress.total} ·{" "}
                  {overallPercent}%
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-border-dark/45">
                <div
                  className="h-full rounded-full bg-brand transition-[width] duration-200 ease-out"
                  style={{ width: `${overallPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[0.75rem] text-text-muted tabular-nums">
                <span className="truncate">
                  {progress.currentReceivedBytes > 0 ? (
                    <>
                      {formatFileSize(progress.currentReceivedBytes)}
                      {progress.currentTotalBytes
                        ? ` / ${formatFileSize(progress.currentTotalBytes)}`
                        : ""}
                    </>
                  ) : (
                    "获取音频中"
                  )}
                </span>
                <span className="inline-flex shrink-0 items-center gap-2.5">
                  <span className={cn(progress.succeeded > 0 && "text-positive")}>
                    成功 {progress.succeeded}
                  </span>
                  {progress.failed.length > 0 ? (
                    <span className="text-negative">失败 {progress.failed.length}</span>
                  ) : null}
                </span>
              </div>
            </div>
          ) : null}

          {/* Failed Summary */}
          {progress.finished && progress.failed.length > 0 ? (
            <div className="space-y-2 rounded-[var(--radius-surface)] bg-negative/10 p-3.5">
              <div className="flex items-center gap-1.5 text-[0.75rem] font-medium text-negative">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  成功 {progress.succeeded} 首，失败 {progress.failed.length} 首
                </span>
              </div>
              <ul className="max-h-28 space-y-1.5 overflow-y-auto pr-1 text-[0.75rem] text-text-secondary">
                {progress.failed.map((item) => (
                  <li key={item.track.id} className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-medium text-text-base">{item.track.title}</span>
                    <span className="shrink-0 text-negative">{item.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              variant="darkPill"
              onClick={() => handleOpenChange(false)}
              className="px-5 py-2 text-[0.8125rem]"
            >
              {progress.downloading ? "取消下载" : progress.finished ? "关闭" : "取消"}
            </Button>

            {progress.finished && progress.failed.length > 0 ? (
              <Button
                variant="brandPill"
                onClick={retryFailed}
                className="px-5 py-2 text-[0.8125rem] normal-case tracking-normal"
              >
                <RotateCcw className="h-4 w-4" />
                重试失败项 ({progress.failed.length})
              </Button>
            ) : (
              <Button
                variant="brandPill"
                disabled={progress.downloading || downloadableCount === 0}
                onClick={startDownload}
                className="px-5 py-2 text-[0.8125rem] normal-case tracking-normal"
              >
                {progress.downloading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    下载中
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    开始下载 ({downloadableCount})
                  </>
                )}
              </Button>
            )}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
