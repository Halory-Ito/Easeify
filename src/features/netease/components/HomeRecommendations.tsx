import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { MediaCard } from "@/components/MediaCard";
import { Link } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useHomeRecommendations } from "../hooks/use-home-recommendations";
import { RecommendationCover, recommendations } from "./RecommendationCover";

export function HomeRecommendations() {
  const { query, configured, ready } = useHomeRecommendations();
  const setup = ready && (!configured || query.data === null);
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-[family-name:var(--font-title)] text-lg font-bold text-text-bright">
          网易云音乐
        </h2>
        {configured && (
          <Button
            variant="icon"
            aria-label="刷新推荐"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw className={query.isFetching ? "size-4 animate-spin" : "size-4"} />
          </Button>
        )}
      </div>
      <div className="media-grid">
        {Object.values(recommendations).map(({ id, label, to }) => {
          const tracks = query.data?.[id];
          return (
            <Link key={id} to={to} className="group min-w-0">
              <MediaCard
                title={label}
                subtitle={
                  setup ? (
                    "网易云歌单"
                  ) : !ready || query.isPending ? (
                    <LoadingIndicator label="加载中" />
                  ) : tracks ? (
                    tracks.length + " 首"
                  ) : (
                    "加载失败"
                  )
                }
              >
                <RecommendationCover kind={id} url={tracks?.[0]?.coverUrl} />
              </MediaCard>
            </Link>
          );
        })}
      </div>
      {setup && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-text-secondary">
          <span>
            {configured
              ? "网易云登录已失效，请更新 MUSIC_U Cookie。"
              : "在设置的「元信息刮削」中配置网易云 MUSIC_U Cookie，查看专属歌单。"}
          </span>
          <Link
            to="/settings"
            className="rounded-[var(--radius-control)] bg-brand px-4 py-2 font-bold text-on-brand"
          >
            前往设置
          </Link>
        </div>
      )}
    </section>
  );
}
