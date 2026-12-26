import { toast } from "sonner";
import type { Track } from "@/lib/db/db";
import { readScraperSettings } from "@/features/scraper/hooks/use-scraper-settings";
import { reportListeningFn } from "@/server/netease";

export function beginReport(track: Track) {
  const id =
    track.source === "netease"
      ? track.sourceId
      : track.onlineMatch?.provider === "netease"
        ? track.onlineMatch.providerId
        : undefined;
  const initial = readScraperSettings();
  if (!id || !/^[1-9]\d{0,18}$/.test(id) || !initial.reportListening || !initial.neteaseCookie)
    return;

  return (time: number) => {
    const send = async () => {
      const current = readScraperSettings();
      if (!current.reportListening || current.neteaseCookie !== initial.neteaseCookie) return;
      const value =
        current.neteaseCookie.match(/(?:^|;\s*)MUSIC_U=([^;]+)/)?.[1] ?? current.neteaseCookie;
      const cookie = "MUSIC_U=" + value;
      const ok = await reportListeningFn({ data: { id, time, cookie } }).catch(() => false);
      if (!ok)
        toast.error("网易云听歌记录同步失败，请检查网络或登录状态", { id: "listening-report" });
    };
    if (navigator.onLine === false) {
      window.addEventListener("online", () => void send(), { once: true });
    } else {
      void send();
    }
  };
}
