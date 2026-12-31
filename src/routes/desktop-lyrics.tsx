import { createFileRoute } from "@tanstack/react-router";
import { DesktopLyricsView } from "@/features/player/components/DesktopLyricsView";

export const Route = createFileRoute("/desktop-lyrics")({
  component: DesktopLyricsView,
});
