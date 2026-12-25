import { describe, expect, it } from "vite-plus/test";
import {
  extractAudioQuality,
  formatFileSize,
  formatQualitySummary,
} from "@/features/local-music/utils/audio-quality";
import { findActiveLyricIndex, parseLrc } from "@/features/local-music/utils/lrc-parser";
import {
  pairAudioEntriesWithLrc,
  parseTitleAndArtistFromFileName,
} from "@/features/local-music/utils/parse-audio-file";

describe("extractAudioQuality", () => {
  it("classifies 24-bit / 96kHz FLAC as Hi-Res", () => {
    const quality = extractAudioQuality(
      {
        tagTypes: ["vorbis"],
        trackInfo: [],
        container: "FLAC",
        codec: "FLAC",
        lossless: true,
        bitsPerSample: 24,
        sampleRate: 96000,
        bitrate: 2840000,
        numberOfChannels: 2,
      },
      "track.flac",
      42_000_000,
    );

    expect(quality.tier).toBe("hi-res");
    expect(quality.badge).toBe("Hi-Res");
    expect(formatQualitySummary(quality)).toBe("FLAC · 24-bit · 96 kHz · 2840 kbps");
    expect(formatFileSize(quality.fileSize)).toBe("40.1 MB");
  });

  it("classifies 16-bit / 44.1kHz FLAC as SQ lossless", () => {
    const quality = extractAudioQuality(
      {
        tagTypes: ["vorbis"],
        trackInfo: [],
        container: "FLAC",
        codec: "FLAC",
        lossless: true,
        bitsPerSample: 16,
        sampleRate: 44100,
        bitrate: 912000,
      },
      "cd-rip.flac",
    );

    expect(quality.tier).toBe("lossless");
    expect(quality.badge).toBe("SQ");
    expect(formatQualitySummary(quality)).toBe("FLAC · 16-bit · 44.1 kHz · 912 kbps");
  });

  it("classifies 320kbps MP3 as HQ", () => {
    const quality = extractAudioQuality(
      {
        tagTypes: ["ID3v2.3"],
        trackInfo: [],
        container: "MPEG",
        codec: "MPEG 1 Layer 3",
        lossless: false,
        sampleRate: 44100,
        bitrate: 320000,
      },
      "song.mp3",
    );

    expect(quality.tier).toBe("hq");
    expect(quality.badge).toBe("HQ");
    expect(quality.format).toBe("MP3");
  });
});

describe("parseLrc & findActiveLyricIndex", () => {
  it("parses multi-timestamp LRC lines and sorts chronologically", () => {
    const raw = `
[ar:周杰伦]
[ti:晴天]
[00:10.50][01:02.00]故事的小黄花
[00:15.00]从出生那年就飘着
`;
    const parsed = parseLrc(raw);
    expect(parsed.synced).toBe(true);
    expect(parsed.lines).toEqual([
      { timeSec: 10.5, text: "故事的小黄花" },
      { timeSec: 15, text: "从出生那年就飘着" },
      { timeSec: 62, text: "故事的小黄花" },
    ]);

    expect(findActiveLyricIndex(parsed.lines, 5)).toBe(-1);
    expect(findActiveLyricIndex(parsed.lines, 12)).toBe(0);
    expect(findActiveLyricIndex(parsed.lines, 20)).toBe(1);
    expect(findActiveLyricIndex(parsed.lines, 70)).toBe(2);
  });

  it("falls back to unsynced plain lyrics when no timestamps exist", () => {
    const parsed = parseLrc("第一行歌词\n第二行歌词");
    expect(parsed.synced).toBe(false);
    expect(parsed.lines).toEqual([
      { timeSec: null, text: "第一行歌词" },
      { timeSec: null, text: "第二行歌词" },
    ]);
  });
});

describe("filename fallback & LRC pairing", () => {
  it("extracts artists and title from 'Artist - Title' filenames", () => {
    expect(parseTitleAndArtistFromFileName("陈奕迅, 王菲 - 因为爱情.flac")).toEqual({
      title: "因为爱情",
      artists: ["陈奕迅", "王菲"],
    });
  });

  it("pairs audio files with matching .lrc files by relative path or base name", () => {
    const audio = new File([new Uint8Array(4)], "晴天.flac", { type: "audio/flac" });
    const lrc = new File(["[00:01.00]test"], "晴天.lrc", { type: "text/plain" });
    const paired = pairAudioEntriesWithLrc([
      { file: audio, relativePath: "Jay/晴天.flac" },
      { file: lrc, relativePath: "Jay/晴天.lrc" },
    ]);

    expect(paired).toHaveLength(1);
    expect(paired[0]?.entry.file.name).toBe("晴天.flac");
    expect(paired[0]?.lrcFile?.name).toBe("晴天.lrc");
  });
});
