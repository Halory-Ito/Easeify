import { parseBuffer } from "music-metadata";
import { describe, expect, it } from "vite-plus/test";
import { embedLyricsIntoAudio } from "@/features/netease/utils/embed-lyrics";
import { parseLocalAudioFile } from "@/features/local-music/utils/parse-audio-file";

const sampleLrc = "[00:01.20]この櫻ノ詩の下\n[00:05.50]花びらが舞い散る";

function makeMinimalFlac(existingComment?: string): Uint8Array {
  // 4-byte "fLaC" + 34-byte STREAMINFO block (+ optional VORBIS_COMMENT block) + 4 dummy audio bytes
  const magic = new TextEncoder().encode("fLaC");
  const streamInfo = new Uint8Array(34);
  // Minimal valid STREAMINFO: 44100 Hz, 2ch, 16-bit
  streamInfo[0] = 0x10; // min block size 4096
  streamInfo[2] = 0x10; // max block size 4096
  streamInfo[10] = 0x0a;
  streamInfo[11] = 0xc4;
  streamInfo[12] = 0x42; // 44100Hz + 2ch + 16bit
  streamInfo[13] = 0xf0;

  const audio = new Uint8Array([0xff, 0xf8, 0x69, 0x00]);

  if (!existingComment) {
    const header = new Uint8Array([0x80, 0x00, 0x00, 34]); // isLast=1, type=0 (STREAMINFO)
    return new Uint8Array([...magic, ...header, ...streamInfo, ...audio]);
  }

  const vendor = new TextEncoder().encode("reference");
  const commentBytes = new TextEncoder().encode(existingComment);
  const vorbis = new Uint8Array(4 + vendor.length + 4 + 4 + commentBytes.length);
  const view = new DataView(vorbis.buffer);
  view.setUint32(0, vendor.length, true);
  vorbis.set(vendor, 4);
  view.setUint32(4 + vendor.length, 1, true);
  view.setUint32(8 + vendor.length, commentBytes.length, true);
  vorbis.set(commentBytes, 12 + vendor.length);

  const infoHeader = new Uint8Array([0x00, 0x00, 0x00, 34]); // isLast=0, type=0
  const vorbisHeader = new Uint8Array([
    0x84, // isLast=1, type=4 (VORBIS_COMMENT)
    (vorbis.length >>> 16) & 0xff,
    (vorbis.length >>> 8) & 0xff,
    vorbis.length & 0xff,
  ]);

  return new Uint8Array([
    ...magic,
    ...infoHeader,
    ...streamInfo,
    ...vorbisHeader,
    ...vorbis,
    ...audio,
  ]);
}

function makeMinimalMp3WithId3v23(title: string): Uint8Array {
  const titleBytes = new TextEncoder().encode(title);
  // TIT2 frame with UTF-8/ISO-8859-1 (encoding=0x00 for ASCII test)
  const payload = new Uint8Array([0x00, ...titleBytes]);
  const frameHeader = new Uint8Array([
    ...new TextEncoder().encode("TIT2"),
    (payload.length >>> 24) & 0xff,
    (payload.length >>> 16) & 0xff,
    (payload.length >>> 8) & 0xff,
    payload.length & 0xff,
    0,
    0,
  ]);
  const tagBodyLen = frameHeader.length + payload.length;
  const id3Header = new Uint8Array([
    ...new TextEncoder().encode("ID3"),
    3,
    0,
    0,
    (tagBodyLen >>> 21) & 0x7f,
    (tagBodyLen >>> 14) & 0x7f,
    (tagBodyLen >>> 7) & 0x7f,
    tagBodyLen & 0x7f,
  ]);
  // Minimal MPEG1 Layer 3 frame header bytes
  const audioFrame = new Uint8Array([0xff, 0xfb, 0x90, 0x00, 0x00, 0x00]);
  return new Uint8Array([...id3Header, ...frameHeader, ...payload, ...audioFrame]);
}

describe("embedLyricsIntoAudio", () => {
  it.each(["flac", "mp3"])(
    "rescans %s with title-first filenames even without lyrics",
    async (ext) => {
      const track = { title: "親愛なるあの日々へ", artists: ["松本文紀"], album: "测试专辑" };
      const source =
        ext === "flac" ? makeMinimalFlac("TITLE=Old") : makeMinimalMp3WithId3v23("Old");
      const result = embedLyricsIntoAudio(source, ext, "", track);
      expect(result.embedded).toBe(false);
      const file = new File([new Uint8Array(result.bytes)], track.title + " - 松本文紀." + ext);
      const parsed = await parseLocalAudioFile(file);
      expect(parsed.track).toMatchObject(track);
    },
  );
  it("embeds UTF-8 synced lyrics into FLAC and preserves existing Vorbis comments", async () => {
    const flac = makeMinimalFlac("TITLE=Sakura");
    const result = embedLyricsIntoAudio(flac, "flac", sampleLrc);

    expect(result.embedded).toBe(true);

    const parsed = await parseBuffer(result.bytes, { mimeType: "audio/flac" });
    expect(parsed.common.title).toBe("Sakura");
    const lyricsTag = parsed.native.vorbis?.find((tag) => tag.id.toUpperCase() === "LYRICS");
    expect(lyricsTag?.value).toBe(sampleLrc);
  });

  it("inserts a new VORBIS_COMMENT block into FLAC without one", async () => {
    const flac = makeMinimalFlac();
    const result = embedLyricsIntoAudio(flac, "flac", sampleLrc);

    expect(result.embedded).toBe(true);
    const parsed = await parseBuffer(result.bytes, { mimeType: "audio/flac" });
    const lyricsTag = parsed.native.vorbis?.find((tag) => tag.id.toUpperCase() === "LYRICS");
    expect(lyricsTag?.value).toBe(sampleLrc);
  });

  it("embeds CJK/Japanese lyrics into MP3 ID3v2.3 USLT frame while preserving existing frames", async () => {
    const mp3 = makeMinimalMp3WithId3v23("Sakura no Uta");
    const result = embedLyricsIntoAudio(mp3, "mp3", sampleLrc);

    expect(result.embedded).toBe(true);

    const parsed = await parseBuffer(result.bytes, { mimeType: "audio/mpeg" });
    expect(parsed.common.title).toBe("Sakura no Uta");
    const uslt = parsed.native["ID3v2.3"]?.find((tag) => tag.id === "USLT");
    expect((uslt?.value as { text?: string } | undefined)?.text).toBe(sampleLrc);
  });

  it("prepends ID3v2.3 tag when MP3 has no existing ID3 header", async () => {
    const rawMp3 = new Uint8Array([0xff, 0xfb, 0x90, 0x00, 0x00, 0x00]);
    const result = embedLyricsIntoAudio(rawMp3, "mp3", sampleLrc);

    expect(result.embedded).toBe(true);
    const parsed = await parseBuffer(result.bytes, { mimeType: "audio/mpeg" });
    const uslt = parsed.native["ID3v2.3"]?.find((tag) => tag.id === "USLT");
    expect((uslt?.value as { text?: string } | undefined)?.text).toBe(sampleLrc);
  });

  it("returns original bytes unchanged for unsupported containers", () => {
    const ogg = new Uint8Array([0x4f, 0x67, 0x67, 0x53]);
    const result = embedLyricsIntoAudio(ogg, "ogg", sampleLrc);
    expect(result.embedded).toBe(false);
    expect(result.bytes).toBe(ogg);
  });
});
