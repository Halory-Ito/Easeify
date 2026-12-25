import type { IFormat } from "music-metadata";
import type { AudioQuality, AudioQualityTier } from "@/lib/db/db";

const LOSSLESS_FORMATS = new Set(["FLAC", "ALAC", "WAV", "AIFF", "APE", "WV", "DSD"]);

function normalizeFormatLabel(format: IFormat, fileName: string): string {
  const codec = format.codec?.toUpperCase() ?? "";
  const container = format.container?.toUpperCase() ?? "";

  if (codec.includes("FLAC") || container.includes("FLAC")) return "FLAC";
  if (codec.includes("ALAC")) return "ALAC";
  if (codec.includes("OPUS")) return "OPUS";
  if (codec.includes("VORBIS")) return "OGG";
  if (codec.includes("AAC") || codec.includes("MPEG 4")) return "AAC";
  if (codec.includes("MPEG") || codec.includes("MP3")) return "MP3";
  if (codec.includes("PCM") || container.includes("WAVE") || container.includes("RIFF")) {
    return "WAV";
  }
  if (container.includes("AIFF")) return "AIFF";

  const ext = fileName.split(".").pop()?.toUpperCase();
  if (ext && ext.length <= 5) return ext;
  return "AUDIO";
}

export function extractAudioQuality(
  format: IFormat,
  fileName: string,
  fileSize?: number,
): AudioQuality {
  const formatLabel = normalizeFormatLabel(format, fileName);
  const lossless = Boolean(format.lossless || LOSSLESS_FORMATS.has(formatLabel));
  const bitrateKbps =
    typeof format.bitrate === "number" && format.bitrate > 0
      ? Math.round(format.bitrate / 1000)
      : undefined;
  const sampleRate =
    typeof format.sampleRate === "number" && format.sampleRate > 0 ? format.sampleRate : undefined;
  const bitDepth =
    typeof format.bitsPerSample === "number" && format.bitsPerSample > 0
      ? format.bitsPerSample
      : undefined;

  let tier: AudioQualityTier = "standard";
  let badge = formatLabel;

  if (lossless) {
    const isHiRes = (bitDepth !== undefined && bitDepth >= 24) || (sampleRate ?? 0) > 48000;
    if (isHiRes) {
      tier = "hi-res";
      badge = "Hi-Res";
    } else {
      tier = "lossless";
      badge = "SQ";
    }
  } else if ((bitrateKbps ?? 0) >= 256) {
    tier = "hq";
    badge = "HQ";
  } else {
    tier = "standard";
    badge = formatLabel;
  }

  return {
    tier,
    badge,
    format: formatLabel,
    codec: format.codec,
    lossless,
    bitrateKbps,
    sampleRate,
    bitDepth,
    channels: format.numberOfChannels,
    fileSize,
  };
}

export function formatSampleRate(sampleRate?: number): string | null {
  if (!sampleRate || sampleRate <= 0) return null;
  const khz = sampleRate / 1000;
  return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(1)} kHz`;
}

export function formatFileSize(bytes?: number): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatQualitySummary(quality?: AudioQuality): string {
  if (!quality) return "";
  const parts: string[] = [quality.format];
  if (quality.bitDepth) {
    parts.push(`${quality.bitDepth}-bit`);
  }
  const sr = formatSampleRate(quality.sampleRate);
  if (sr) {
    parts.push(sr);
  }
  if (quality.bitrateKbps) {
    parts.push(`${quality.bitrateKbps} kbps`);
  }
  return parts.join(" · ");
}
