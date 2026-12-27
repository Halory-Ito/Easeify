import { Download, Loader2 } from "lucide-react";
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
import { TrackCover } from "@/features/local-music/components/TrackCover";
import { formatFileSize } from "@/features/local-music/utils/audio-quality";
import { useDownloadDialogStore } from "@/features/netease/hooks/use-download-dialog";
import {
  DEFAULT_FOLDER_VALUE,
  useTrackDownload,
} from "@/features/netease/hooks/use-track-download";
import {
  FOLDER_MODES,
  NAMING_PRESETS,
  type FolderMode,
  type NamingPresetId,
} from "@/features/netease/utils/download-naming";
import type { AudioQualityTier } from "@/lib/db/db";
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

export function DownloadTrackDialog() {
  const track = useDownloadDialogStore((s) => s.track);
  const close = useDownloadDialogStore((s) => s.close);

  const {
    prefs,
    selectedLevel,
    qualityOptions,
    qualitiesLoading,
    hasPlayableQuality,
    canDownload,
    folders,
    selectedFolder,
    selectedFolderValue,
    previewPath,
    progress,
    selectQuality,
    selectNamingPreset,
    setCustomTemplate,
    selectFolder,
    setFolderMode,
    folderMode,
    hasPlaylistPath,
    setEmbedLyrics,
    setIncludeLyrics,
    startDownload,
    cancel,
  } = useTrackDownload(track, close);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      if (progress.downloading) cancel();
      close();
    }
  };

  return (
    <Dialog open={Boolean(track)} onOpenChange={handleOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-[460px]">
        <DialogHeader>
          <DialogTitle>下载在线歌曲</DialogTitle>
        </DialogHeader>

        {track ? (
          <div className="min-w-0 space-y-4">
            {/* Track Summary */}
            <div className="flex min-w-0 items-center gap-3 rounded-[var(--radius-surface)] bg-bg-interactive/60 p-3">
              <TrackCover
                trackId={track.source === "local" ? track.id : undefined}
                remoteCoverUrl={track.coverUrl ?? track.onlineMatch?.coverUrl}
                alt={track.title}
                className="h-12 w-12 shrink-0 rounded-[var(--radius-media)]"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.9375rem] font-bold text-text-bright">
                  {track.title}
                </p>
                <p className="truncate text-[0.75rem] text-text-muted">
                  {track.artists.join(" / ")}
                  {track.album ? ` · ${track.album}` : ""}
                </p>
              </div>
            </div>

            {/* Quality Select */}
            <div className="flex items-center justify-between gap-4">
              <Label className="text-[0.8125rem] font-medium text-text-secondary">下载音质</Label>
              {qualitiesLoading ? (
                <div className="h-9 w-[220px] animate-pulse rounded-[var(--radius-control)] bg-bg-interactive" />
              ) : (
                <Select
                  value={hasPlayableQuality ? selectedLevel : ""}
                  disabled={progress.downloading}
                  onValueChange={(value) => selectQuality(value as NeteaseAudioLevel)}
                >
                  <SelectTrigger
                    aria-label="选择下载音质"
                    className="w-[220px] text-[0.8125rem] font-medium hover:bg-bg-card-elevated"
                  >
                    <SelectValue placeholder={hasPlayableQuality ? "选择音质" : "暂无可下载音质"} />
                  </SelectTrigger>
                  <SelectContent showScrollButtons={false}>
                    {qualityOptions.map((option) => (
                      <SelectItem
                        key={option.level}
                        value={option.level}
                        disabled={!option.playable}
                        className="data-[disabled]:opacity-40 data-[disabled]:grayscale"
                      >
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
              )}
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

            {/* Switches */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-4">
                <Label
                  htmlFor="download-folder-mode"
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
                    id="download-folder-mode"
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
                  htmlFor="download-embed-lyrics"
                  className="cursor-pointer text-[0.8125rem] font-medium text-text-secondary"
                >
                  嵌入歌词到音频文件
                </Label>
                <Switch
                  id="download-embed-lyrics"
                  disabled={progress.downloading}
                  checked={prefs.embedLyrics}
                  onCheckedChange={setEmbedLyrics}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <Label
                  htmlFor="download-include-lyrics"
                  className="cursor-pointer text-[0.8125rem] font-medium text-text-secondary"
                >
                  同时下载歌词（.lrc）
                </Label>
                <Switch
                  id="download-include-lyrics"
                  disabled={progress.downloading}
                  checked={prefs.includeLyrics}
                  onCheckedChange={setIncludeLyrics}
                />
              </div>
            </div>

            {!qualitiesLoading && hasPlayableQuality && !canDownload && !progress.error && (
              <p role="status" className="text-[0.75rem] text-text-secondary">
                该音质可播放，暂不可下载。请选择其他音质。
              </p>
            )}
            {/* Path & Filename Preview */}
            {canDownload && (
              <div className="rounded-[var(--radius-surface)] bg-bg-interactive/60 px-3.5 py-2.5 text-[0.75rem] text-text-secondary">
                <span className="text-text-muted">保存为：</span>
                <span className="break-all font-medium text-text-base">{previewPath}</span>
              </div>
            )}

            {/* Download Progress / Error */}
            {progress.downloading ? (
              <div className="space-y-2 rounded-[var(--radius-surface)] bg-bg-interactive/60 p-3.5">
                <div className="flex items-center justify-between text-[0.75rem] text-text-secondary tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-medium text-text-base">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
                    正在下载
                  </span>
                  <span>
                    {progress.receivedBytes > 0 ? (
                      <>
                        {formatFileSize(progress.receivedBytes)}
                        {progress.totalBytes ? ` / ${formatFileSize(progress.totalBytes)}` : ""}
                        {progress.percent !== null ? ` (${progress.percent}%)` : ""}
                      </>
                    ) : (
                      "获取音频中"
                    )}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-border-dark/45">
                  <div
                    className="h-full rounded-full bg-brand transition-[width] duration-200 ease-out"
                    style={{ width: `${progress.percent ?? 30}%` }}
                  />
                </div>
              </div>
            ) : progress.error ? (
              <p className="text-[0.75rem] text-negative">{progress.error}</p>
            ) : null}

            <DialogFooter>
              <Button
                variant="darkPill"
                onClick={() => handleOpenChange(false)}
                className="px-5 py-2 text-[0.8125rem]"
              >
                {progress.downloading ? "取消下载" : "取消"}
              </Button>
              <Button
                variant="brandPill"
                disabled={progress.downloading || qualitiesLoading || !canDownload}
                onClick={() => void startDownload()}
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
                    开始下载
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
