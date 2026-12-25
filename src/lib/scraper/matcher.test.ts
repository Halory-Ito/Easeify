import { describe, expect, it } from "vite-plus/test";
import {
  normalizeMatchText,
  pickBestCandidate,
  scoreAlbumCandidate,
  scoreArtistCandidate,
  scoreTrackCandidate,
} from "@/lib/scraper/matcher";

describe("scraper matcher", () => {
  it("normalizes fullwidth, CJK punctuation, and case", () => {
    expect(normalizeMatchText("Dear Moments（Original）")).toBe("dear moments original");
    expect(normalizeMatchText("  M.Graveyard  ")).toBe("m graveyard");
  });

  it("ranks the closest track match considering title, artist, album, and duration", () => {
    const query = {
      title: "you(Vocal)",
      artists: ["癒月"],
      album: "Thanks You",
      durationSec: 216,
    };

    const exactScore = scoreTrackCandidate(query, {
      title: "you (Vocal)",
      artists: ["癒月"],
      album: "Thanks You",
      durationSec: 217,
    });

    const wrongScore = scoreTrackCandidate(query, {
      title: "you - Piano Arrange",
      artists: ["Other Artist"],
      album: "Unrelated",
      durationSec: 320,
    });

    expect(exactScore).toBeGreaterThanOrEqual(95);
    expect(wrongScore).toBeLessThan(40);
  });

  it("matches artists via primary name or aliases", () => {
    expect(scoreArtistCandidate("はな", "はな")).toBe(100);
    expect(scoreArtistCandidate("Hana", "はな", ["Hana", "花"])).toBeGreaterThanOrEqual(90);
  });

  it("disambiguates same-named albums using artist filter", () => {
    const query = { name: "Thanks You", artist: "癒月" };
    const matched = scoreAlbumCandidate(query, "Thanks You", ["癒月", "dai"]);
    const other = scoreAlbumCandidate(query, "Thanks You", ["Someone Else"]);
    expect(matched).toBeGreaterThan(other);
  });

  it("picks the highest scoring candidate above threshold", () => {
    const picked = pickBestCandidate(
      [
        { id: "1", score: 20 },
        { id: "2", score: 88 },
        { id: "3", score: 65 },
      ],
      (item) => item.score,
      35,
    );
    expect(picked?.item.id).toBe("2");
    expect(pickBestCandidate([{ id: "1", score: 20 }], (i) => i.score, 35)).toBeNull();
  });
});
