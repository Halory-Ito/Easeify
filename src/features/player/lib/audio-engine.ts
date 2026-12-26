import { ListeningSession } from "./listening-session";
import type { Track } from "@/lib/db/db";
import { selectCurrentTrack, usePlayerStore } from "@/features/player/stores/player-store";

const ownerKey = "easeify:playback-owner";
const engineKey = Symbol.for("easeify.audio-engine");
type PlayerWindow = Window & { [engineKey]?: AudioEngine };

/**
 * Lightweight browser-only HTML5 Audio + Media Session controller.
 * Keeps high-frequency playback events out of React component trees.
 */
class AudioEngine {
  private constructor() {}

  static instance() {
    if (typeof window === "undefined") return new AudioEngine();
    const host: PlayerWindow = window;
    return (host[engineKey] ??= new AudioEngine());
  }

  private coordinatePlayback(audio: HTMLAudioElement) {
    const owner = crypto.getRandomValues(new Uint32Array(4)).join("-");
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(ownerKey);
    const yieldPlayback = (other: string | null) => {
      if (!other || other === owner || audio.paused) return;
      try {
        // Ignore delayed notifications if this window has since reclaimed playback.
        if (localStorage.getItem(ownerKey) === owner) return;
      } catch {
        // BroadcastChannel also works when persistent storage is disabled.
      }
      audio.pause();
      usePlayerStore.getState().setPlaying(false);
    };
    window.addEventListener("storage", (event) => {
      if (event.key === ownerKey) yieldPlayback(event.newValue);
    });
    if (channel) channel.onmessage = (event) => yieldPlayback(event.data);
    audio.addEventListener("play", () => {
      if (audio.paused) return;
      try {
        localStorage.setItem(ownerKey, owner);
      } catch {
        // Fall back to the live channel.
      }
      channel?.postMessage(owner);
    });
  }
  private trackId?: string;
  private track?: Track;
  private session?: ListeningSession;
  private pendingSeekSec: number | null = null;

  stopSession(): void {
    this.audio?.pause();
    this.session?.finish();
    this.session = undefined;
    this.track = undefined;
    this.trackId = undefined;
    this.pendingSeekSec = null;
  }
  private audio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private activeCoverObjectUrl: string | null = null;

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === "undefined") {
      return null;
    }
    if (!this.audio) {
      const audio = new Audio();
      this.coordinatePlayback(audio);
      audio.preload = "metadata";
      const onPlaying = () => {
        if (
          !this.track ||
          audio.paused ||
          audio.seeking ||
          audio.readyState < 2 ||
          this.track.id !== selectCurrentTrack(usePlayerStore.getState())?.id
        )
          return;
        this.session ??= new ListeningSession(this.track);
        this.session.resume();
      };
      audio.addEventListener("playing", onPlaying);
      for (const event of ["waiting", "seeking", "pause"]) {
        audio.addEventListener(event, () => this.session?.suspend());
      }
      audio.addEventListener("seeked", () => {
        if (audio.readyState >= 3) onPlaying();
      });
      window.addEventListener("pagehide", () => {
        this.session?.finish();
        this.session = undefined;
      });
      window.addEventListener("pageshow", (event) => {
        if (event.persisted) onPlaying();
      });
      audio.addEventListener("timeupdate", () => {
        if (this.pendingSeekSec !== null) return;
        if (this.trackId !== selectCurrentTrack(usePlayerStore.getState())?.id) return;
        usePlayerStore.getState().setCurrentTime(audio.currentTime);
      });
      audio.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          usePlayerStore.getState().setDuration(audio.duration);
        }
        if (this.pendingSeekSec !== null) {
          const target =
            Number.isFinite(audio.duration) && audio.duration > 0
              ? Math.min(this.pendingSeekSec, Math.max(0, audio.duration - 0.5))
              : this.pendingSeekSec;
          this.pendingSeekSec = null;
          if (target > 0) {
            audio.currentTime = target;
          }
        }
      });
      audio.addEventListener("ended", () => {
        this.session?.finish();
        this.session = undefined;
        const state = usePlayerStore.getState();
        if (this.trackId !== selectCurrentTrack(state)?.id) return;
        if (
          state.repeatMode === "one" ||
          (state.repeatMode === "all" && state.queue.length === 1)
        ) {
          audio.currentTime = 0;
          void audio.play();
        } else {
          state.nextTrack();
        }
      });
      audio.addEventListener("error", () => {
        this.session?.finish();
        this.session = undefined;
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

    this.stopSession();
    this.track = track;
    this.revokePreviousUrl();
    if (options?.isObjectUrl) {
      this.activeObjectUrl = src;
    }
    if (options?.isCoverObjectUrl && options.coverUrl) {
      this.activeCoverObjectUrl = options.coverUrl;
    }

    const { volume, muted, currentTime } = usePlayerStore.getState();
    this.trackId = track.id;
    this.pendingSeekSec = currentTime > 0 ? currentTime : null;
    audio.src = src;
    audio.volume = muted ? 0 : volume;
    void audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      usePlayerStore.getState().setPlaying(false);
    });
    this.updateMediaSession(track, options?.coverUrl ?? track.coverUrl);
  }

  replay(track: Track): void {
    const store = usePlayerStore.getState();
    if (this.trackId !== track.id || !this.audio) {
      store.playTrack(track);
      return;
    }
    this.audio.pause();
    this.session?.finish();
    this.session = undefined;
    store.playTrack(track);
    this.audio.currentTime = 0;
    this.play();
  }

  play(): void {
    const audio = this.ensureAudio();
    if (!audio || !audio.src || this.trackId !== selectCurrentTrack(usePlayerStore.getState())?.id)
      return;
    void audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      usePlayerStore.getState().setPlaying(false);
    });
  }

  pause(): void {
    this.audio?.pause();
  }

  seek(seconds: number): void {
    const audio = this.ensureAudio();
    const clamped = Math.max(0, seconds);
    if (!audio) return;
    if (!audio.src || this.pendingSeekSec !== null) {
      this.pendingSeekSec = clamped;
      usePlayerStore.getState().setCurrentTime(clamped);
      return;
    }
    audio.currentTime = clamped;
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

export const audioEngine = AudioEngine.instance();
