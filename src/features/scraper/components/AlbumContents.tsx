import { useMemo } from "react";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { AlbumSong } from "@/lib/scraper/types";
import type { Track } from "@/lib/db/db";
import { albumContents } from "../utils/album-contents";

export function AlbumContents({
  songs,
  tracks,
  total,
}: {
  songs: AlbumSong[];
  tracks: Track[];
  total?: number;
}) {
  const rows = useMemo(() => albumContents(songs, tracks), [songs, tracks]);
  const missing = rows.filter((row) => row.missing).length;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className="self-start">
          专辑曲目（{rows.length}） ·{" "}
          {missing
            ? "缺少 " + missing + " 首"
            : total && total > rows.length
              ? "目录不完整"
              : "已收齐"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogTitle>专辑曲目</DialogTitle>
        <DialogDescription>
          {total && total > rows.length
            ? "在线仅返回 " + rows.length + " / " + total + " 首，以下为已知曲目。"
            : "按在线专辑顺序排列"}{" "}
          · 本地缺少 {missing} 首
        </DialogDescription>
        {rows.map((row, index) => (
          <div key={row.providerId + ":" + index} className="flex items-center gap-3 text-sm">
            <span className="text-text-muted">{index + 1}</span>
            <div className="min-w-0 flex-1">
              <p>{row.title}</p>
              <p className="text-xs text-text-muted">{row.artists.join(" / ")}</p>
            </div>
            <span className={row.missing ? "text-warning" : "text-text-muted"}>
              {row.missing ? "本地缺失" : "已收录"}
            </span>
          </div>
        ))}
      </DialogContent>
    </Dialog>
  );
}
