import { useInfiniteQuery } from "@tanstack/react-query";
import { useNeteaseSession } from "@/features/netease/hooks/use-home-recommendations";
import { neteaseClient } from "@/lib/netease";
import { getFreshnessPolicy } from "@/lib/query-freshness";

export function useUserPlaylists() {
  const { cookie, ready, sessionId } = useNeteaseSession();
  const query = useInfiniteQuery({
    queryKey: ["netease", "user-playlists", sessionId],
    enabled: ready && !!cookie,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const page = await neteaseClient.getUserPlaylists({ cookie, offset: pageParam });
      if (!page) throw new Error("登录信息已失效，请在设置中更新网易云 Cookie");
      return page;
    },
    getNextPageParam: (page) => page.next,
    ...getFreshnessPolicy("STANDARD"),
    retry: false,
  });
  return {
    query,
    configured: !!cookie,
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
  };
}
