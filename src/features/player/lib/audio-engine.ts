import type { Track } from "@/lib/db/db";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";

/**
 * Lightweight browser-only HTML5 Audio + Media Session controller.
 * Keeps high-frequency playback events out of React component trees.
 */
class AudioEngine {
  private trackId?: string;
  private audio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private activeCoverObjectUrl: string | null = null;

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === "undefined") {
      return null;
    }
    if (!this.audio) {
      const audio = new Audio();
      audio.preload = "metadata";
      audio.addEventListener("timeupdate", () => {
        if (this.trackId !== selectCurrentTrack(usePlayerStore.getState())?.id) return;
        usePlayerStore.getState().setCurrentTime(audio.currentTime);
      });
      audio.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          usePlayerStore.getState().setDuration(audio.duration);
        }
      });
      audio.addEventListener("ended", () => {
        const state = usePlayerStore.getState();
        if (this.trackId !== selectCurrentTrack(state)?.id) return;
        if (state.repeatMode === "one") {
          audio.currentTime = 0;
          void audio.play();
        } else {
          state.nextTrack();
        }
      });
      audio.addEventListener("error", () => {
        usePlayerStore.getState().setPlaying(false);
        usePlayerStore.getState().setPlaybackError("浏览器无法解码当前音频格式或文件已失效");
      });
      this.audio = audio;
    }
    return this.audio;
  }

  private revokePreviousUrl(): void {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if (this.activeCoverObjectUrl) {
      URL.revokeObjectURL(this.activeCoverObjectUrl);
      this.activeCoverObjectUrl = null;
    }
  }

  loadAndPlay(
    src: string,
    track: Track,
    options?: { isObjectUrl?: boolean; coverUrl?: string; isCoverObjectUrl?: boolean },
  ): void {
    const audio = this.ensureAudio();
    if (!audio) return;

    this.revokePreviousUrl();
    if (options?.isObjectUrl) {
      this.activeObjectUrl = src;
    }
    if (options?.isCoverObjectUrl && options.coverUrl) {
      this.activeCoverObjectUrl = options.coverUrl;
    }

    const { volume, muted } = usePlayerStore.getState();
    this.trackId = track.id;
    audio.src = src;
    audio.volume = muted ? 0 : volume;
    audio.currentTime = usePlayerStore.getState().currentTime;
    void audio.play().catch(() => {
      usePlayerStore.getState().setPlaying(false);
    });
    this.updateMediaSession(track, options?.coverUrl ?? track.coverUrl);
  }

  play(): void {
    const audio = this.ensureAudio();
    if (!audio || !audio.src || this.trackId !== selectCurrentTrack(usePlayerStore.getState())?.id)
      return;
    void audio.play().catch(() => {
      usePlayerStore.getState().setPlaying(false);
    });
  }

  pause(): void {
    this.audio?.pause();
  }

  seek(seconds: number): void {
    const audio = this.ensureAudio();
    if (!audio) return;
    if (!audio.src) {
      usePlayerStore.getState().setCurrentTime(Math.max(0, seconds));
      return;
    }
    audio.currentTime = Math.max(0, seconds);
    usePlayerStore.getState().setCurrentTime(audio.currentTime);
  }

  setVolume(volume: number, muted: boolean): void {
    const audio = this.ensureAudio();
    if (!audio) return;
    audio.volume = muted ? 0 : Math.max(0, Math.min(1, volume));
  }

  private updateMediaSession(track: Track, artworkUrl?: string): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artists.join(", "),
      album: track.album,
      artwork: artworkUrl ? [{ src: artworkUrl }] : [],
    });
    navigator.mediaSession.setActionHandler("play", () => {
      usePlayerStore.getState().setPlaying(true);
      this.play();
    });
    navigator.mediaSession.setActionHandler("pause", () => {
      usePlayerStore.getState().setPlaying(false);
      this.pause();
    });
    navigator.mediaSession.setActionHandler("previoustrack", () => {
      usePlayerStore.getState().prevTrack();
    });
    navigator.mediaSession.setActionHandler("nexttrack", () => {
      usePlayerStore.getState().nextTrack();
    });
  }
}

export const audioEngine = new AudioEngine();
