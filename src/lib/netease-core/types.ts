export const NETEASE_AUDIO_LEVELS = ["standard", "exhigh", "lossless", "hires"] as const;
export type NeteaseAudioLevel = (typeof NETEASE_AUDIO_LEVELS)[number];

export interface NeteaseTrackDTO {
  id: string;
  title: string;
  artists: string[];
  album: string;
  coverUrl?: string;
  durationSec: number;
}

export interface NeteaseArtistDTO {
  id: string;
  name: string;
  alias?: string[];
  avatarUrl?: string;
  musicCount?: number;
  albumCount?: number;
}

export interface NeteaseAlbumDTO {
  id: string;
  name: string;
  artists: string[];
  coverUrl?: string;
  trackCount?: number;
  publishTime?: number;
}

export interface NeteasePlaylistDTO {
  id: string;
  name: string;
  description?: string;
  coverUrl?: string;
  tracks: NeteaseTrackDTO[];
}

export interface NeteaseTrackUrlResult {
  url: string | null;
  level?: string;
  format?: string;
  bitrateKbps?: number;
  size?: number;
  isTrial?: boolean;
  trialStartSec?: number;
  trialEndSec?: number;
}

export interface NeteaseLyricsDTO {
  lrc: string;
  tlyric?: string;
  romalrc?: string;
  yrc?: string;
}

export interface NeteaseTrackQualityOption {
  level: NeteaseAudioLevel;
  playable: boolean;
  downloadable?: boolean;
}

export interface NeteaseUserPlaylistItem {
  id: string;
  name: string;
  count: number;
  collected: boolean;
  cover?: string;
}

export interface NeteaseUserPlaylistsPage {
  items: NeteaseUserPlaylistItem[];
  next: number | null;
}

export interface NeteaseMusicCloudPage {
  uid: string;
  tracks: NeteaseTrackDTO[];
  next: number | null;
}

export interface NeteaseHomeRecommendations {
  radar: NeteaseTrackDTO[] | null;
  daily: NeteaseTrackDTO[] | null;
}
