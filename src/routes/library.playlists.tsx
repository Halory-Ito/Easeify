import { createFileRoute } from "@tanstack/react-router";

import { LibraryPlaylists } from "@/features/library/components/LibraryPlaylists";
export const Route = createFileRoute("/library/playlists")({ component: LibraryPlaylists });
