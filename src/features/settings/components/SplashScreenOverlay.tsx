import { useSplashOverlay } from "@/features/settings/hooks/use-splash-screen";
import { cn } from "@/lib/utils";

export function SplashScreenOverlay() {
  const { phase, mediaUrl, mediaKind, dismiss } = useSplashOverlay();

  if (phase === "hidden" || !mediaUrl || !mediaKind) return null;

  const isVisible = phase === "visible";
  const isExiting = phase === "exiting";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="启动画面，点击或按 Esc 跳过"
      onClick={dismiss}
      className={cn(
        "fixed inset-0 z-[100] flex cursor-pointer items-center justify-center overflow-hidden bg-bg-base transition-opacity duration-500 ease-out select-none",
        isVisible ? "opacity-100" : "opacity-0",
        isExiting && "pointer-events-none ease-in-out",
      )}
    >
      <div
        className={cn(
          "h-full w-full transition-[opacity,transform] duration-500 ease-out",
          phase === "entering" && "scale-[1.04] opacity-0",
          isVisible && "scale-100 opacity-100",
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
    </div>
  );
}
