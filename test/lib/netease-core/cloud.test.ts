import { expect, it, vi } from "vite-plus/test";
import { getCloudFile, resolveCloudDownload } from "@/lib/netease-core/cloud";

const params = { trackId: "123", cookie: "MUSIC_U=test" };
function makeApi(data: unknown) {
  return {
    user_cloud_detail: vi.fn(async () => ({
      body: {
        code: 200,
        data: [{ songId: 123, fileName: "demo.flac", bitrate: 1012000, fileSize: 9000 }],
      },
    })),
    song_cloud_download: vi.fn(async () => ({ body: { code: 200, data } })),
  };
}
it("reports the upload format and normalizes bitrate without returning a signed URL", async () => {
  const api = makeApi({ url: "http://m701.music.126.net/cloud.flac" });
  expect(await getCloudFile(api, params)).toEqual({
    level: "lossless",
    format: "FLAC",
    size: 9000,
    bitrateKbps: 1012,
  });
  expect(api.song_cloud_download).not.toHaveBeenCalled();
  expect(await resolveCloudDownload(api, params)).toMatchObject({
    url: "https://m701.music.126.net/cloud.flac",
    format: "FLAC",
  });
  expect(api.song_cloud_download).toHaveBeenCalledWith({ id: "123", cookie: params.cookie });
});
it("requires a matching cloud entry in the signed-in account", async () => {
  const api = makeApi({ url: "https://m701.music.126.net/a.mp3" });
  expect(await resolveCloudDownload(api, { trackId: "123" })).toEqual({ url: null });
  expect(await resolveCloudDownload(api, { ...params, trackId: "456" })).toEqual({ url: null });
  expect(api.song_cloud_download).not.toHaveBeenCalled();
});
it.each([
  { url: "https://music.126.net.example.org/a.mp3" },
  { url: "https://m701.music.126.net/a.mp3", freeTrialInfo: { start: 0, end: 30 } },
])("rejects invalid cloud links", async (data) => {
  expect(await resolveCloudDownload(makeApi(data), params)).toEqual({ url: null });
});
