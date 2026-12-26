import { createFileRoute } from "@tanstack/react-router";

const HOME_PLACEHOLDER_ART = [
  "  /\\_/\\     ♪",
  " ( o.o )  ♫",
  "  > ^ <",
  " /|   |\\",
  "(_|   |_)",
].join("\n");

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <div className="flex min-h-full flex-col gap-6">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
        <h1 className="font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
          欢迎回到 Easeify
        </h1>
      </header>

      <div className="empty-state flex-1 gap-4">
        <p className="text-[0.9375rem] text-text-muted">这里还没准备，先来卖个萌吧</p>
        <pre
          aria-hidden="true"
          className="font-mono text-left text-[0.875rem] leading-snug text-text-secondary select-none"
        >
          {HOME_PLACEHOLDER_ART}
        </pre>
      </div>
    </div>
  );
}
