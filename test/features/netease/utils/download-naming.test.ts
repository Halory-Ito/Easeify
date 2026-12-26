import { describe, expect, it } from "vite-plus/test";
import {
  buildDownloadFileName,
  buildDownloadPreviewPath,
  parseDownloadPreferences,
  resolveAudioExtension,
  sanitizeFileName,
} from "@/features/netease/utils/download-naming";

const sampleTrack = {
  title: "Merry Christmas Mr. Lawrence",
  artists: ["坂本龍一"],
  album: "Merry Christmas Mr. Lawrence",
};

describe("download-naming", () => {
  it("sanitizes illegal path characters and reserved Windows device names", () => {
    expect(sanitizeFileName('a/b:c*d?"e<f>g|h')).toBe("a_b_c_d__e_f_g_h");
    expect(sanitizeFileName("  ...CON...  ")).toBe("CON_");
    expect(sanitizeFileName("   ")).toBe("track");
  });

  it("renders preset and custom templates with expected extension", () => {
    expect(
      buildDownloadFileName(sampleTrack, {
        preset: "artist-title",
        customTemplate: "",
        level: "lossless",
      }),
    ).toBe("坂本龍一 - Merry Christmas Mr. Lawrence.flac");

    expect(
      buildDownloadFileName(sampleTrack, {
        preset: "title-artist",
        customTemplate: "",
        level: "exhigh",
      }),
    ).toBe("Merry Christmas Mr. Lawrence - 坂本龍一.mp3");

    expect(
      buildDownloadFileName(sampleTrack, {
        preset: "custom",
        customTemplate: "[{quality}] {artist} - {album} - {title}",
        level: "hires",
      }),
    ).toBe("[Hi-Res] 坂本龍一 - Merry Christmas Mr. Lawrence - Merry Christmas Mr. Lawrence.flac");
  });

  it("resolves extension from response format header, content-type, or level fallback", () => {
    expect(resolveAudioExtension("FLAC", "audio/mpeg", "exhigh")).toBe("flac");
    expect(resolveAudioExtension(null, "audio/mp4", "exhigh")).toBe("m4a");
    expect(resolveAudioExtension(null, null, "lossless")).toBe("flac");
    expect(resolveAudioExtension(null, null, "standard")).toBe("mp3");
  });

  it("builds preview path with optional folder and album subdirectory", () => {
    expect(
      buildDownloadPreviewPath("song.flac", {
        folderName: "Music",
        album: "Album: Vol.1",
        createAlbumFolder: true,
      }),
    ).toBe("Music / Album_ Vol.1 / song.flac");

    expect(
      buildDownloadPreviewPath("song.flac", {
        folderName: "Music",
        album: "Album",
        createAlbumFolder: false,
      }),
    ).toBe("Music / song.flac");

    expect(
      buildDownloadPreviewPath("song.flac", {
        createAlbumFolder: true,
      }),
    ).toBe("song.flac");
  });

  it("parses stored download preferences safely", () => {
    expect(parseDownloadPreferences(null)).toEqual({
      quality: "lossless",
      namingPreset: "artist-title",
      customTemplate: "{artist} - {title}",
      folderId: "",
      createAlbumFolder: false,
      embedLyrics: true,
      includeLyrics: false,
    });
    expect(
      parseDownloadPreferences(
        '{"quality":"hires","namingPreset":"custom","customTemplate":"{title}","folderId":"dir-1","createAlbumFolder":true,"embedLyrics":false,"includeLyrics":true}',
      ),
    ).toEqual({
      quality: "hires",
      namingPreset: "custom",
      customTemplate: "{title}",
      folderId: "dir-1",
      createAlbumFolder: true,
      embedLyrics: false,
      includeLyrics: true,
    });
    expect(parseDownloadPreferences("broken")).toEqual({
      quality: "lossless",
      namingPreset: "artist-title",
      customTemplate: "{artist} - {title}",
      folderId: "",
      createAlbumFolder: false,
      embedLyrics: true,
      includeLyrics: false,
    });
  });
});
