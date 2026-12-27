import { describe, expect, it } from "vite-plus/test";
import {
  buildDownloadFileName,
  buildDownloadPreviewPath,
  downloadSubdirectory,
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

  it("uses the same folder hierarchy for the preview and saved file", () => {
    const subDir = downloadSubdirectory("playlist", {
      album: "Album",
      playlistPath: ["Galgame OST", "Makura"],
    });
    expect(subDir).toBe("Galgame OST/Makura");
    expect(buildDownloadPreviewPath("song.mp3", { folderName: "Music", subDir })).toBe(
      "Music / Galgame OST / Makura / song.mp3",
    );
    expect(downloadSubdirectory("playlist", { playlistPath: ["Makura"] })).toBe("Makura");
    expect(downloadSubdirectory("playlist", { playlistPath: ["..", "A/B", "C:D"] })).toBe(
      "track/A_B/C_D",
    );
    expect(downloadSubdirectory("playlist")).toBeUndefined();
    expect(downloadSubdirectory("artist", { artists: ["坂本龍一", "David Sylvian"] })).toBe(
      "坂本龍一, David Sylvian",
    );
    expect(downloadSubdirectory("artist", { artists: ["  "] })).toBe("未知艺术家");
    expect(downloadSubdirectory("album", { album: "Album: Vol.1" })).toBe("Album_ Vol.1");
    expect(
      downloadSubdirectory("artist-album", {
        artists: ["松本文紀"],
        album: "ATRI: OST",
      }),
    ).toBe("松本文紀/ATRI_ OST");
    expect(
      buildDownloadPreviewPath("song.mp3", {
        folderName: "Music",
        subDir: downloadSubdirectory("artist-album", {
          artists: ["松本文紀"],
          album: "ATRI: OST",
        }),
      }),
    ).toBe("Music / 松本文紀 / ATRI_ OST / song.mp3");
    expect(downloadSubdirectory("none", { artists: ["松本文紀"], album: "Album" })).toBeUndefined();
    expect(buildDownloadPreviewPath("song.mp3", { subDir })).toBe("song.mp3");
    expect(parseDownloadPreferences('{"folderMode":"artist"}').folderMode).toBe("artist");
    expect(parseDownloadPreferences('{"folderMode":"artist-album"}').folderMode).toBe(
      "artist-album",
    );
    expect(parseDownloadPreferences('{"folderMode":"playlist"}').folderMode).toBe("playlist");
  });

  it("parses stored download preferences safely", () => {
    expect(parseDownloadPreferences(null)).toEqual({
      quality: "lossless",
      namingPreset: "artist-title",
      customTemplate: "{artist} - {title}",
      folderId: "",
      folderMode: "none",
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
      folderMode: "album",
      embedLyrics: false,
      includeLyrics: true,
    });
    expect(parseDownloadPreferences("broken")).toEqual({
      quality: "lossless",
      namingPreset: "artist-title",
      customTemplate: "{artist} - {title}",
      folderId: "",
      folderMode: "none",
      embedLyrics: true,
      includeLyrics: false,
    });
  });
});
