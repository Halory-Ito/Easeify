import { expect, it } from "vite-plus/test";
import { validateDownload } from "@/features/netease/utils/validate-download";

it("checks FLAC stream parameters and file length before saving", () => {
  const bytes = new Uint8Array(64);
  const view = new DataView(bytes.buffer);
  expect(() => validateDownload(bytes, "hires", 64)).toThrow();
  view.setUint32(0, 0x664c6143);
  view.setUint32(4, 0x80000022);
  view.setUint32(18, (44100 << 12) | (15 << 4));
  expect(() => validateDownload(bytes, "hires", 64)).toThrow(/16 bit/);
  validateDownload(bytes, "lossless", 64);
  view.setUint32(18, (96000 << 12) | (23 << 4));
  validateDownload(bytes, "hires", 64);
  expect(() => validateDownload(bytes, "hires", 65)).toThrow();
});
