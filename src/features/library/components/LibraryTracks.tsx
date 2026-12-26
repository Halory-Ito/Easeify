import { LibraryHeader } from "./LibraryHeader";
import { libraryScrollRefs } from "../stores/library-tab-store";
import { Play, RefreshCw, ShieldCheck } from "lucide-react";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useLibrarySession } from "@/features/library/hooks/use-library-session";
import { LocalTrackList } from "@/features/local-music/components/LocalTrackList";
import { TrackContextMenu } from "@/features/local-music/components/TrackContextMenu";
import { useLocalMusicImport } from "@/features/local-music/hooks/use-local-music";
import { useTrackContextMenu } from "@/features/local-music/hooks/use-track-context-menu";
import { audioEngine } from "@/features/player/lib/audio-engine";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
export function LibraryTracks() {
  const {
    localFolders,
    localTracks,
    isLoading: catalogLoading,
    manualScanning,
    pendingPermissionFolders,
    hasAutoScanFolders,
    authorizeAndScan,
    rescanAll,
  } = useLibrarySession();
  const { addLocalFolderFromFileList } = useLocalMusicImport();

  const [webManualScanning, setWebManualScanning] = useState(false);
  const manualScanInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = manualScanInputRef.current;
    if (input) {
      input.setAttribute("webkitdirectory", "");
      input.setAttribute("directory", "");
    }
  }, []);

  const isScanningNow = manualScanning || webManualScanning;

  const handleManualScanClick = () => {
    if (hasAutoScanFolders) {
      void rescanAll();
      return;
    }
    manualScanInputRef.current?.click();
  };

  const handleManualScanChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      const targetFolderId = localFolders.length === 1 ? localFolders[0]?.id : undefined;
      setWebManualScanning(true);
      try {
        await addLocalFolderFromFileList(files, targetFolderId);
      } finally {
        setWebManualScanning(false);
      }
    }
    event.target.value = "";
  };

  const currentTrack = usePlayerStore(selectCurrentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const setQueue = usePlayerStore((s) => s.setQueue);
  const togglePlay = usePlayerStore((s) => s.togglePlay);

  const handlePlayTrack = (index: number) => {
    const target = localTracks[index];
    if (!target) return;
    if (currentTrack?.id === target.id) {
      if (isPlaying) {
        audioEngine.pause();
      } else {
        audioEngine.play();
      }
      togglePlay();
      return;
    }
    setQueue(localTracks, index);
  };

  const trackMenu = useTrackContextMenu(localTracks, handlePlayTrack);

  return (
    <>
      <LibraryHeader>
        <TooltipProvider>
          <div className="flex flex-wrap items-center gap-2">
            {pendingPermissionFolders.length > 0 && !isScanningNow ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="授权并扫描文件夹"
                    onClick={() => void authorizeAndScan()}
                    className="h-10 w-10 bg-bg-interactive text-brand hover:bg-bg-card-elevated"
                  >
                    <ShieldCheck className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>授权并扫描文件夹</TooltipContent>
              </Tooltip>
            ) : null}

            {localFolders.length > 0 ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="重新扫描文件夹检测曲目变动"
                    disabled={isScanningNow}
                    onClick={handleManualScanClick}
                    className="h-10 w-10 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
                  >
                    <RefreshCw className={cn("h-4 w-4", isScanningNow && "animate-spin")} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>检查文件夹曲目变动</TooltipContent>
              </Tooltip>
            ) : null}

            {localTracks.length > 0 ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="播放全部"
                    onClick={() => setQueue(localTracks, 0)}
                    className="h-10 w-10 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
                  >
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>播放全部</TooltipContent>
              </Tooltip>
            ) : null}

            <Input
              ref={manualScanInputRef}
              type="file"
              multiple
              onChange={handleManualScanChange}
              className="sr-only"
            />
          </div>
        </TooltipProvider>
      </LibraryHeader>
      {catalogLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-14 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive"
            />
          ))}
        </div>
      ) : (
        <LocalTrackList
          tracks={localTracks}
          currentTrackId={currentTrack?.id ?? null}
          isPlaying={isPlaying}
          rowsRef={libraryScrollRefs.tracks}
          fillHeight
          onPlayTrack={handlePlayTrack}
          onRowContextMenu={trackMenu.openContextMenu}
        />
      )}
      <TrackContextMenu
        target={trackMenu.target}
        currentTrackId={currentTrack?.id ?? null}
        isPlaying={isPlaying}
        onClose={trackMenu.closeContextMenu}
        {...trackMenu.actions}
      />
    </>
  );
}
