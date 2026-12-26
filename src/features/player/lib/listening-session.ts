import { getEaseifyDb, type Track } from "@/lib/db/db";
import { beginReport } from "./listening-report";

export class ListeningSession {
  private startedAt: number | null = null;
  private elapsed = 0;
  private finished = false;
  private readonly report;
  private readonly row;

  constructor(track: Track) {
    this.report = beginReport(track);
    this.row = getEaseifyDb()
      ?.playHistory.add({
        trackId: track.id,
        playedAt: Date.now(),
        onlineTrack: track.source === "netease" ? track : undefined,
      })
      .catch(() => undefined);
  }

  resume() {
    if (!this.finished) this.startedAt ??= performance.now();
  }

  suspend() {
    if (this.startedAt === null) return;
    this.elapsed += performance.now() - this.startedAt;
    this.startedAt = null;
    this.save();
  }

  private save() {
    const listenedSec = Math.floor(this.elapsed / 1000);
    void this.row
      ?.then((id) => {
        if (id !== undefined) return getEaseifyDb()?.playHistory.update(id, { listenedSec });
      })
      .catch(() => undefined);
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.suspend();
    const seconds = Math.floor(this.elapsed / 1000);
    if (seconds > 0) this.report?.(seconds);
  }
}
