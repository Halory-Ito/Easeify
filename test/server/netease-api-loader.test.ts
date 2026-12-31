import { createRequire } from "node:module";
import { describe, expect, it } from "vite-plus/test";
import { getLazyNeteaseApi } from "@/server/netease-api-loader";

describe("netease-api-loader", () => {
  it("resolves used Netease endpoints lazily without loading express or all 462 modules", () => {
    const api = getLazyNeteaseApi();

    expect(typeof api.user_account).toBe("function");
    expect(typeof api.cloudsearch).toBe("function");
    expect(typeof api.song_url_v1).toBe("function");
    expect("user_detail_new" in api).toBe(true);

    // Rejects Promise-like probing, path traversal, and missing endpoints.
    expect(api.then).toBeUndefined();
    expect(api["../server"]).toBeUndefined();
    expect(api.nonexistent_endpoint_xyz).toBeUndefined();
    expect("nonexistent_endpoint_xyz" in api).toBe(false);

    // Verify express server wrapper was never eagerly pulled into require.cache.
    const require = createRequire(import.meta.url);
    const loadedKeys = Object.keys(require.cache);
    expect(
      loadedKeys.some((key) =>
        key.replace(/\\/g, "/").includes("@neteasecloudmusicapienhanced/api/server.js"),
      ),
    ).toBe(false);
  });
});
