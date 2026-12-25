import type {
  MetadataScraperAdapter,
  ScraperProviderId,
  ScraperProviderMeta,
} from "@/lib/scraper/types";
import { neteaseScraperAdapter } from "@/server/scraper/adapters/netease-adapter";

const DEFAULT_PROVIDER_ID: ScraperProviderId = "netease";

const adapterRegistry = new Map<ScraperProviderId, MetadataScraperAdapter>([
  [neteaseScraperAdapter.id, neteaseScraperAdapter],
]);

export function registerScraperAdapter(adapter: MetadataScraperAdapter): void {
  adapterRegistry.set(adapter.id, adapter);
}

export function listScraperProviders(): ScraperProviderMeta[] {
  return Array.from(adapterRegistry.values()).map((adapter) => ({
    id: adapter.id,
    name: adapter.name,
    description: adapter.description,
  }));
}

export function getScraperAdapter(provider?: ScraperProviderId): MetadataScraperAdapter {
  const targetId = provider ?? DEFAULT_PROVIDER_ID;
  const adapter = adapterRegistry.get(targetId) ?? adapterRegistry.get(DEFAULT_PROVIDER_ID);
  if (!adapter) {
    throw new Error(`未找到可用的元信息刮削适配器：${targetId}`);
  }
  return adapter;
}

/**
 * Returns adapters ordered by preference so callers can fall back across
 * multiple providers once additional sources are registered.
 */
export function getOrderedScraperAdapters(preferred?: ScraperProviderId): MetadataScraperAdapter[] {
  const ordered: MetadataScraperAdapter[] = [];
  const primary = getScraperAdapter(preferred);
  ordered.push(primary);
  for (const adapter of adapterRegistry.values()) {
    if (adapter.id !== primary.id) {
      ordered.push(adapter);
    }
  }
  return ordered;
}
