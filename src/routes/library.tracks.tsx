import { createFileRoute } from "@tanstack/react-router";

import { LibraryTracks } from "@/features/library/components/LibraryTracks";
export const Route = createFileRoute("/library/tracks")({ component: LibraryTracks });
