import { createFileRoute } from "@tanstack/react-router";
import { RecommendationPage } from "@/features/netease/components/RecommendationPage";

export const Route = createFileRoute("/recommendations/radar")({
  component: () => <RecommendationPage kind="radar" />,
});
