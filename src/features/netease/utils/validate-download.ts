import type { NeteaseAudioLevel } from "@/server/netease-online";

export class DownloadQualityError extends Error {}

export function validateDownload(
  bytes: Uint8Array,
  level: NeteaseAudioLevel | "cloud",
  expectedSize: number,
) {
  if (expectedSize > 0 && bytes.length !== expectedSize) {
    throw new Error("音频文件大小与预期不符，未保存");
  }
  if (level !== "hires" && level !== "lossless") return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Native FLAC starts with fLaC and a 34-byte STREAMINFO block.
  if (
    bytes.length <= 42 ||
    view.getUint32(0) !== 0x664c6143 ||
    (view.getUint32(4) & 0x7fffffff) !== 34
  ) {
    throw new Error("返回的音频不是有效的 FLAC 文件，未保存");
  }
  const info = view.getUint32(18);
  const sampleRate = info >>> 12;
  const bits = ((info >>> 4) & 31) + 1;
  if (!sampleRate || bits < 4) throw new Error("无法读取音频参数，未保存");
  if (level === "hires" && bits <= 16 && sampleRate <= 48000) {
    throw new DownloadQualityError(
      `实际音质为 ${bits} bit / ${sampleRate / 1000} kHz，未达到 Hi-Res，未保存`,
    );
  }
}
