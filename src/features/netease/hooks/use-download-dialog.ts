import { create } from "zustand";
import type { Track } from "@/lib/db/db";

interface DownloadDialogState {
  track: Track | null;
  playlistId?: string;
  open: (track: Track, playlistId?: string) => void;
  close: () => void;
}

export const useDownloadDialogStore = create<DownloadDialogState>((set) => ({
  track: null,
  open: (track, playlistId) => set({ track, playlistId }),
  close: () => set({ track: null, playlistId: undefined }),
}));

export function getDownloadableNeteaseId(track: Track | null | undefined): string | null {
  if (!track) return null;
  if (track.source === "netease" && track.sourceId) return track.sourceId;
  if (track.onlineMatch?.provider === "netease" && track.onlineMatch.providerId) {
    return track.onlineMatch.providerId;
  }
  return null;
}

export function openDownloadDialog(track: Track, playlistId?: string): void {
  if (!getDownloadableNeteaseId(track)) return;
  useDownloadDialogStore.getState().open(track, playlistId);
}
