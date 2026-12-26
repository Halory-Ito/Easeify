import { describe, expect, it } from "vite-plus/test";
import { assertServerPayload, isRecord, SERVER_UNAVAILABLE_MESSAGE } from "@/lib/server-fn-guard";

describe("server-fn-guard", () => {
  it("rejects raw Response returned from SPA HTML fallback instead of crashing callers", () => {
    const htmlFallback = new Response("<!DOCTYPE html><html></html>", {
      status: 200,
      headers: { "content-type": "text/html" },
    });

    expect(() =>
      assertServerPayload(
        htmlFallback,
        (v): v is { tracks: unknown[]; total: number } => isRecord(v) && Array.isArray(v.tracks),
      ),
    ).toThrow(SERVER_UNAVAILABLE_MESSAGE);
  });

  it("rejects objects missing expected fields", () => {
    expect(() =>
      assertServerPayload(
        { foo: "bar" },
        (v): v is { items: unknown[] } => isRecord(v) && Array.isArray(v.items),
      ),
    ).toThrow(SERVER_UNAVAILABLE_MESSAGE);
  });

  it("passes valid payloads through unchanged", () => {
    const payload = { tracks: [], total: 0 };
    const result = assertServerPayload(
      payload,
      (v): v is { tracks: unknown[]; total: number } =>
        isRecord(v) && Array.isArray(v.tracks) && typeof v.total === "number",
    );
    expect(result).toBe(payload);
  });
});
