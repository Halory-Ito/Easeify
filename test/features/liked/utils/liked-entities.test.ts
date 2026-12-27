import { describe, expect, it } from "vite-plus/test";
import { buildLikedEntityKey, filterLikedEntities } from "@/features/liked/utils/liked-entities";
import type { LikedEntityRecord } from "@/lib/db/db";

describe("liked-entities", () => {
  it("builds stable normalized keys for local and online artists and albums", () => {
    expect(buildLikedEntityKey({ kind: "artist", source: "local", name: "  松本文紀  " })).toBe(
      "artist:local:松本文紀",
    );
    expect(
      buildLikedEntityKey({
        kind: "artist",
        source: "netease",
        name: "Fuminori Matsumoto",
        providerId: "12345",
      }),
    ).toBe("artist:netease:12345");
    expect(
      buildLikedEntityKey({
        kind: "album",
        source: "local",
        name: "ATRI OST",
        artist: "松本文紀",
      }),
    ).toBe("album:local:atri ost::松本文紀");
    expect(
      buildLikedEntityKey({
        kind: "album",
        source: "netease",
        name: "ATRI OST",
        providerId: "99887",
      }),
    ).toBe("album:netease:99887");
  });

  it("filters liked entities by name or album artist", () => {
    const items: LikedEntityRecord[] = [
      {
        key: "album:local:atri::松本文紀",
        kind: "album",
        source: "local",
        name: "ATRI -My Dear Moments-",
        artist: "松本文紀",
        likedAt: 2,
      },
      {
        key: "album:netease:100",
        kind: "album",
        source: "netease",
        name: "Coda",
        artist: "坂本龍一",
        providerId: "100",
        likedAt: 1,
      },
    ];

    expect(filterLikedEntities(items, "").length).toBe(2);
    expect(filterLikedEntities(items, "坂本").map((i) => i.key)).toEqual(["album:netease:100"]);
    expect(filterLikedEntities(items, "atri").map((i) => i.key)).toEqual([
      "album:local:atri::松本文紀",
    ]);
  });
});
