import { createFileRoute, Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";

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
        <div className="flex items-center gap-3">
          <Link to="/search">
            <Button variant="darkPill">
              <Search className="h-4 w-4" />
              搜索网易云
            </Button>
          </Link>
          <Link to="/library">
            <Button variant="brandPill">打开音乐库</Button>
          </Link>
        </div>
      </header>
    </div>
  );
}
