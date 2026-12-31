import { createFileRoute } from "@tanstack/react-router";
import { HomeStatsGrid } from "@/features/home/components/HomeStatsGrid";
import { UserProfileBanner } from "@/features/home/components/UserProfileBanner";
import { useHomeBannerBackground } from "@/features/home/hooks/use-home-banner-background";
import { useHomeProfileMedia } from "@/features/home/hooks/use-home-profile-media";
import { useHomeProfile, useHomeStats } from "@/features/home/hooks/use-home-stats";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  const {
    profile,
    isLoading: profileLoading,
    isFetching,
    configured,
    ready: profileReady,
    profileSettled,
    expired,
    mediaRefreshRevision,
    refetch,
  } = useHomeProfile();
  const {
    customBannerUrl,
    hasCustomBanner,
    bannerLoading,
    position: bannerPosition,
    busy: bannerBusy,
    changeBanner,
    resetBanner,
    savePosition,
  } = useHomeBannerBackground();
  const { avatarUrl, remoteBannerUrl } = useHomeProfileMedia({
    profile,
    ready: profileReady,
    canRevalidate: profileSettled,
    hasCustomBanner,
    refreshRevision: mediaRefreshRevision,
  });
  const { stats, isLoading: statsLoading } = useHomeStats();

  return (
    <div className="flex min-h-full flex-col gap-6 pb-4">
      <UserProfileBanner
        profile={profile}
        avatarUrl={avatarUrl}
        remoteBannerUrl={remoteBannerUrl}
        customBannerUrl={customBannerUrl}
        hasCustomBanner={hasCustomBanner}
        bannerLoading={bannerLoading}
        bannerPosition={bannerPosition}
        bannerBusy={bannerBusy}
        isLoading={profileLoading}
        isFetching={isFetching}
        configured={configured}
        expired={expired}
        onRefresh={() => void refetch()}
        onChangeBanner={(file) => void changeBanner(file)}
        onResetBanner={() => void resetBanner()}
        onSavePosition={savePosition}
      />

      <HomeStatsGrid stats={stats} isLoading={statsLoading} />
    </div>
  );
}
