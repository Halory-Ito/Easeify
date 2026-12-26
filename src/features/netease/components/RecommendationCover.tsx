import { CalendarDays, Radar } from "lucide-react";
import { useState } from "react";
import { PlaylistCover } from "@/features/library/components/PlaylistCover";

export const recommendations = {
  radar: { id: "radar", label: "私人雷达", icon: Radar, to: "/recommendations/radar" },
  daily: { id: "daily", label: "每日推荐", icon: CalendarDays, to: "/recommendations/daily" },
} as const;

export function RecommendationCover({
  kind,
  url,
}: {
  kind: keyof typeof recommendations;
  url?: string;
}) {
  const [failed, setFailed] = useState<string>();
  const Icon = recommendations[kind].icon;
  return (
    <div
      onErrorCapture={() => setFailed(url)}
      className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[var(--radius-media)] bg-bg-card-mid shadow-[var(--shadow-medium)]"
    >
      {url && failed !== url ? (
        <PlaylistCover
          key={url}
          playlistId={"recommendation:" + kind}
          remoteCoverUrl={url}
          alt=""
          className="size-full rounded-none"
        />
      ) : (
        <Icon aria-hidden="true" className="size-10 text-brand" />
      )}
    </div>
  );
}
