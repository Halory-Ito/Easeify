import { useSplashOverlay } from "@/features/settings/hooks/use-splash-screen";
import { cn } from "@/lib/utils";

export function SplashScreenOverlay() {
  const { phase, isPreview, mediaUrl, mediaKind, dismiss } = useSplashOverlay();

  if (phase === "hidden") return null;

  const isLoading = phase === "loading";
  const isEntering = phase === "entering";
  const isVisible = phase === "visible";
  const isExiting = phase === "exiting";

  // Keep the backdrop opaque on startup so page content never flashes before the splash.
  const backdropVisible = isPreview ? isVisible : !isExiting;
  const mediaVisible = isVisible && Boolean(mediaUrl && mediaKind);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="启动画面，点击或按 Esc 跳过"
      onClick={dismiss}
      className={cn(
        "fixed inset-0 z-[100] flex cursor-pointer items-center justify-center overflow-hidden bg-bg-base transition-opacity duration-500 ease-out select-none",
        backdropVisible ? "opacity-100" : "opacity-0",
        isExiting && "pointer-events-none ease-in-out",
      )}
    >
      {mediaUrl && mediaKind ? (
        <div
          className={cn(
            "h-full w-full transition-[opacity,transform] duration-500 ease-out",
            (isLoading || isEntering) && "scale-[1.04] opacity-0",
            mediaVisible && "scale-100 opacity-100",
            isExiting && "scale-[1.03] opacity-0 ease-in-out",
          )}
        >
          {mediaKind === "video" ? (
            <video
              src={mediaUrl}
              autoPlay
              muted
              loop
              playsInline
              onError={dismiss}
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src={mediaUrl}
              alt="Easeify 启动画面"
              onError={dismiss}
              className="h-full w-full object-cover"
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
