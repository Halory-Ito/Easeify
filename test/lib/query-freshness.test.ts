import { describe, expect, it } from "vite-plus/test";
import { type FreshnessTier, GC_TIME, getFreshnessPolicy, STALE_TIME } from "@/lib/query-freshness";

describe("query-freshness", () => {
  it("keeps staleTime strictly increasing across freshness tiers", () => {
    const orderedTiers: FreshnessTier[] = [
      "REALTIME",
      "SHORT",
      "STANDARD",
      "LONG",
      "STATIC",
      "IMMUTABLE",
    ];

    for (let i = 1; i < orderedTiers.length; i += 1) {
      const prev = STALE_TIME[orderedTiers[i - 1]];
      const curr = STALE_TIME[orderedTiers[i]];
      expect(curr).toBeGreaterThan(prev);
    }
  });

  it("ensures browser gcTime matches GC_TIME and is never shorter than staleTime", () => {
    const tiers = Object.keys(STALE_TIME) as FreshnessTier[];
    for (const tier of tiers) {
      const policy = getFreshnessPolicy(tier, { isServer: false });
      expect(policy.staleTime).toBe(STALE_TIME[tier]);
      expect(policy.gcTime).toBe(GC_TIME[tier]);
      expect(policy.gcTime).toBeGreaterThanOrEqual(policy.staleTime);
    }
  });

  it("uses Infinity gcTime on the server to avoid leaking timers during SSR and prerender", () => {
    const tiers = Object.keys(STALE_TIME) as FreshnessTier[];
    for (const tier of tiers) {
      const policy = getFreshnessPolicy(tier, { isServer: true });
      expect(policy.staleTime).toBe(STALE_TIME[tier]);
      expect(policy.gcTime).toBe(Number.POSITIVE_INFINITY);
    }
  });
});
