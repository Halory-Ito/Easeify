import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const searchParamsSchema = z.object({
  q: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/search")({
  validateSearch: (search) => searchParamsSchema.parse(search),
  component: SearchPage,
});

function SearchPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
        搜索
      </h1>
    </div>
  );
}
