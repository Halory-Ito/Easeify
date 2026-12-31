import { Link } from "@tanstack/react-router";
import { ImagePlus, Move, RefreshCw, RotateCcw, Settings, UserRound } from "lucide-react";
import { type ChangeEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  type BannerPosition,
  DEFAULT_BANNER_POSITION,
} from "@/features/home/hooks/use-home-banner-background";
import { applyCoverDragDelta, type ImageDimensions } from "@/lib/image-position";
import type { NeteaseUserProfileDTO } from "@/lib/netease";
import { cn } from "@/lib/utils";

export interface UserProfileBannerProps {
  profile: NeteaseUserProfileDTO | null;
  avatarUrl?: string | null;
  remoteBannerUrl?: string | null;
  customBannerUrl: string | null;
  hasCustomBanner: boolean;
  bannerLoading: boolean;
  bannerPosition: BannerPosition;
  bannerBusy: boolean;
  isLoading: boolean;
  isFetching: boolean;
  configured: boolean;
  expired: boolean;
  onRefresh: () => void;
  onChangeBanner: (file: File) => void;
  onResetBanner: () => void;
  onSavePosition: (position: BannerPosition) => void;
}

export function UserProfileBanner({
  profile,
  avatarUrl,
  remoteBannerUrl,
  customBannerUrl,
  hasCustomBanner,
  bannerLoading,
  bannerPosition,
  bannerBusy,
  isLoading,
  isFetching,
  configured,
  expired,
  onRefresh,
  onChangeBanner,
  onResetBanner,
  onSavePosition,
}: UserProfileBannerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const naturalSizeRef = useRef<ImageDimensions | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origin: BannerPosition;
  } | null>(null);

  const [repositioning, setRepositioning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [draftPosition, setDraftPosition] = useState<BannerPosition>(bannerPosition);

  useEffect(() => {
    if (!repositioning) {
      setDraftPosition(bannerPosition);
    }
  }, [bannerPosition, repositioning]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setRepositioning(false);
      onChangeBanner(file);
    }
    event.target.value = "";
  };

  const handleStartReposition = () => {
    setDraftPosition(bannerPosition);
    setRepositioning(true);
  };

  const handleCancelReposition = () => {
    dragStateRef.current = null;
    setDragging(false);
    setDraftPosition(bannerPosition);
    setRepositioning(false);
  };

  const handleSaveReposition = () => {
    dragStateRef.current = null;
    setDragging(false);
    onSavePosition(draftPosition);
    setRepositioning(false);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!repositioning) return;
    if ((event.target as HTMLElement).closest("button")) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: draftPosition,
    };
    setDragging(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const container = bannerRef.current;
    if (!drag || !container || drag.pointerId !== event.pointerId) return;
    const rect = container.getBoundingClientRect();
    setDraftPosition(
      applyCoverDragDelta(
        drag.origin,
        { dx: event.clientX - drag.startX, dy: event.clientY - drag.startY },
        { width: rect.width, height: rect.height },
        naturalSizeRef.current,
      ),
    );
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragStateRef.current = null;
    setDragging(false);
  };

  if (isLoading) {
    return (
      <section
        aria-label="用户信息加载中"
        className="overflow-hidden rounded-[var(--radius-surface)] bg-bg-interactive/45"
      >
        <div className="h-40 animate-pulse bg-bg-interactive/70 sm:h-48" />
        <div className="flex items-end gap-4 px-6 pb-5">
          <div className="-mt-12 h-20 w-20 shrink-0 animate-pulse rounded-full border-4 border-bg-surface bg-bg-card-elevated sm:h-24 sm:w-24" />
          <div className="flex-1 space-y-2 pt-3">
            <div className="h-6 w-40 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive" />
            <div className="h-4 w-64 animate-pulse rounded-[var(--radius-control)] bg-bg-interactive/70" />
          </div>
        </div>
      </section>
    );
  }

  const resolvedAvatarUrl = avatarUrl !== undefined ? avatarUrl : (profile?.avatarUrl ?? null);
  const resolvedRemoteBannerUrl =
    remoteBannerUrl !== undefined ? remoteBannerUrl : (profile?.backgroundUrl ?? null);
  const bannerUrl = hasCustomBanner
    ? customBannerUrl
    : bannerLoading
      ? null
      : resolvedRemoteBannerUrl;
  const activePosition = repositioning ? draftPosition : bannerPosition;

  return (
    <section
      aria-label="用户资料"
      className="overflow-hidden rounded-[var(--radius-surface)] bg-bg-interactive/45 shadow-[var(--shadow-medium)]"
    >
      <Input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        aria-label="选择自定义首页背景图"
        onChange={handleFileChange}
        className="sr-only"
      />

      {/* Background Cover Banner */}
      <div
        ref={bannerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={cn(
          "group relative h-40 w-full overflow-hidden bg-bg-card-elevated sm:h-48",
          repositioning && "touch-none select-none",
          repositioning && (dragging ? "cursor-grabbing" : "cursor-grab"),
        )}
      >
        {bannerUrl ? (
          <>
            <img
              src={bannerUrl}
              alt={profile ? `${profile.nickname} 的背景图片` : "自定义首页背景图片"}
              draggable={false}
              onLoad={(event) => {
                naturalSizeRef.current = {
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                };
              }}
              style={{ objectPosition: `${activePosition.x}% ${activePosition.y}%` }}
              className="pointer-events-none h-full w-full object-cover select-none"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-black/15 to-transparent" />
          </>
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-brand/20 via-bg-card-elevated to-bg-surface" />
        )}

        {repositioning ? (
          <>
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-bg-surface/85 px-3 py-1 text-[0.75rem] font-medium text-text-base shadow-[var(--shadow-medium)] backdrop-blur-sm tabular-nums">
                <Move className="h-3.5 w-3.5 text-brand" />
                拖动图片调整位置（{draftPosition.x}% / {draftPosition.y}%）
              </span>
            </div>

            <div className="absolute top-3 right-3 flex items-center gap-1.5">
              <Button
                variant="darkPill"
                onClick={() => setDraftPosition(DEFAULT_BANNER_POSITION)}
                className="h-8 bg-bg-surface/85 px-3 py-1 text-[0.75rem] backdrop-blur-sm hover:bg-bg-surface"
              >
                居中
              </Button>
              <Button
                variant="darkPill"
                onClick={handleCancelReposition}
                className="h-8 bg-bg-surface/85 px-3 py-1 text-[0.75rem] backdrop-blur-sm hover:bg-bg-surface"
              >
                取消
              </Button>
              <Button
                variant="brandPill"
                onClick={handleSaveReposition}
                className="h-8 px-3.5 py-1 text-[0.75rem] normal-case tracking-normal"
              >
                保存位置
              </Button>
            </div>
          </>
        ) : (
          <TooltipProvider>
            <div
              className={cn(
                "absolute top-3 right-3 flex items-center gap-1.5 transition-opacity",
                isFetching || bannerBusy
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
              )}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="自定义背景图"
                    disabled={bannerBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 w-8 bg-bg-surface/80 text-text-base backdrop-blur-sm hover:bg-bg-surface"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{hasCustomBanner ? "更换背景图" : "自定义背景图"}</TooltipContent>
              </Tooltip>

              {bannerUrl ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="icon"
                      aria-label="调整背景位置"
                      disabled={bannerBusy}
                      onClick={handleStartReposition}
                      className="h-8 w-8 bg-bg-surface/80 text-text-base backdrop-blur-sm hover:bg-bg-surface"
                    >
                      <Move className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>调整背景位置</TooltipContent>
                </Tooltip>
              ) : null}

              {hasCustomBanner ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="icon"
                      aria-label="恢复默认背景图"
                      disabled={bannerBusy}
                      onClick={onResetBanner}
                      className="h-8 w-8 bg-bg-surface/80 text-text-base backdrop-blur-sm hover:bg-bg-surface"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>恢复默认背景图</TooltipContent>
                </Tooltip>
              ) : null}

              {configured && profile ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="icon"
                      aria-label="刷新用户资料"
                      disabled={isFetching}
                      onClick={onRefresh}
                      className="h-8 w-8 bg-bg-surface/80 text-text-base backdrop-blur-sm hover:bg-bg-surface"
                    >
                      <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>刷新资料</TooltipContent>
                </Tooltip>
              ) : null}
            </div>
          </TooltipProvider>
        )}
      </div>

      {/* Profile Identity Area */}
      <div className="relative flex flex-col gap-4 px-6 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
          {/* Circular User Avatar */}
          <div className="-mt-12 flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-bg-surface bg-bg-card-elevated shadow-[var(--shadow-heavy)] sm:-mt-14 sm:h-24 sm:w-24">
            {resolvedAvatarUrl ? (
              <img
                src={resolvedAvatarUrl}
                alt={profile?.nickname ?? "用户头像"}
                className="h-full w-full object-cover"
              />
            ) : (
              <UserRound className="h-10 w-10 text-text-muted" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5 sm:pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate font-[family-name:var(--font-title)] text-[1.5rem] font-bold leading-tight text-text-bright">
                {profile ? profile.nickname : "欢迎回到 Easeify"}
              </h1>
              {profile && typeof profile.level === "number" ? (
                <span className="inline-flex items-center rounded-[var(--radius-control)] bg-brand px-2.5 py-0.5 text-[0.75rem] font-bold text-on-brand tabular-nums">
                  Lv.{profile.level}
                </span>
              ) : null}
              {profile && typeof profile.listenSongs === "number" ? (
                <span className="inline-flex items-center rounded-[var(--radius-control)] bg-bg-interactive px-2.5 py-0.5 text-[0.75rem] font-medium text-text-secondary tabular-nums">
                  云端累计听歌 {profile.listenSongs.toLocaleString("zh-CN")} 首
                </span>
              ) : null}
            </div>

            <p
              className={cn(
                "line-clamp-2 text-[0.875rem]",
                profile?.signature ? "text-text-secondary" : "text-text-muted",
              )}
            >
              {profile
                ? profile.signature || "这个人很懒，还没有留下签名"
                : expired
                  ? "网易云 Cookie 已失效，请前往设置更新以展示账号信息。"
                  : "在设置中配置网易云 Cookie，即可展示头像、背景图、等级与个人签名。"}
            </p>
          </div>
        </div>

        {!profile ? (
          <Link
            to="/settings"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-brand px-4 py-2 text-[0.8125rem] font-bold text-on-brand transition-opacity hover:opacity-90"
          >
            <Settings className="h-3.5 w-3.5" />
            前往设置
          </Link>
        ) : null}
      </div>
    </section>
  );
}
