/**
 * 统一的数据保鲜时间（TanStack Query `staleTime` / `gcTime`）分级标准。
 *
 * 按数据更新频率划分为 6 个等级，项目内所有 Query 均应通过 `getFreshnessPolicy`
 * 或 `STALE_TIME` / `GC_TIME` 引用，避免散落硬编码魔法数字。
 */
export const STALE_TIME = {
  /** L0 实时（0ms）：扫码状态、短期有效音频直链、实时任务进度，每次访问均重新校验 */
  REALTIME: 0,
  /** L1 高频（1 分钟）：榜单、每日推荐、最近播放、高频变动动态 */
  SHORT: 1000 * 60,
  /** L2 常规（5 分钟，全局默认）：搜索结果、在线歌单详情、用户收藏列表 */
  STANDARD: 1000 * 60 * 5,
  /** L3 低频（30 分钟）：歌手/专辑详情、歌曲基础元数据、用户资料 */
  LONG: 1000 * 60 * 30,
  /** L4 准静态（24 小时）：歌词文本、曲风分类标签、音质字典、系统字体列表 */
  STATIC: 1000 * 60 * 60 * 24,
  /** L5 永久（Infinity）：不可变静态快照，或仅由显式 `invalidateQueries` 触发更新的数据 */
  IMMUTABLE: Number.POSITIVE_INFINITY,
} as const;

export type FreshnessTier = keyof typeof STALE_TIME;

export const GC_TIME: Record<FreshnessTier, number> = {
  REALTIME: 1000 * 60,
  SHORT: 1000 * 60 * 5,
  STANDARD: 1000 * 60 * 15,
  LONG: 1000 * 60 * 60,
  STATIC: 1000 * 60 * 60 * 24,
  IMMUTABLE: Number.POSITIVE_INFINITY,
};

export interface FreshnessPolicy {
  staleTime: number;
  gcTime: number;
}

/**
 * 返回可直接展开到 TanStack Query `queryOptions` / `useQuery` / `QueryClient` 的缓存策略。
 * 在服务端（SSR / 预渲染）环境下将 `gcTime` 设为 `Infinity`，避免在 Node.js 进程中遗留长定时回收句柄。
 */
export function getFreshnessPolicy(
  tier: FreshnessTier,
  options?: { isServer?: boolean },
): FreshnessPolicy {
  const isServer = options?.isServer ?? typeof window === "undefined";
  return {
    staleTime: STALE_TIME[tier],
    gcTime: isServer ? Number.POSITIVE_INFINITY : GC_TIME[tier],
  };
}
