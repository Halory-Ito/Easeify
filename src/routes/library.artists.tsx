import { createFileRoute } from "@tanstack/react-router";

import { LibraryCatalog } from "@/features/library/components/LibraryCatalog";
export const Route = createFileRoute("/library/artists")({
  component: () => <LibraryCatalog section="artists" />,
});
