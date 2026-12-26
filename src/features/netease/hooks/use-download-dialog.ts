import { create } from "zustand";
import type { Track } from "@/lib/db/db";

interface DownloadDialogState {
  track: Track | null;
  open: (track: Track) => void;
  close: () => void;
}

export const useDownloadDialogStore = create<DownloadDialogState>((set) => ({
  track: null,
  open: (track) => set({ track }),
  close: () => set({ track: null }),
}));

export function getDownloadableNeteaseId(track: Track | null | undefined): string | null {
  if (!track) return null;
  if (track.source === "netease" && track.sourceId) return track.sourceId;
  if (track.onlineMatch?.provider === "netease" && track.onlineMatch.providerId) {
    return track.onlineMatch.providerId;
  }
  return null;
}

export function openDownloadDialog(track: Track): void {
  if (!getDownloadableNeteaseId(track)) return;
  useDownloadDialogStore.getState().open(track);
}
