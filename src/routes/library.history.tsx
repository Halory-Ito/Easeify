import { createFileRoute } from "@tanstack/react-router";
import { LibraryHeader } from "@/features/library/components/LibraryHeader";
import { PlaybackHistory } from "@/features/library/components/PlaybackHistory";
export const Route = createFileRoute("/library/history")({
  component: () => (
    <>
      <LibraryHeader />
      <PlaybackHistory />
    </>
  ),
});
