import { HomeRecommendations } from "@/features/netease/components/HomeRecommendations";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
          欢迎回到 Easeify
        </h1>
      </header>
      <HomeRecommendations />
    </div>
  );
}
