import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { materials, type Material, useMaterial } from "../hooks/use-material";

export function MaterialSelector() {
  const { preference, select } = useMaterial();
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 py-5">
      <h2 className="text-[0.9375rem] font-bold text-text-base">界面材质</h2>
      <div
        role="group"
        aria-label="界面材质"
        className="flex flex-wrap gap-1 rounded-[var(--radius-control)] bg-bg-interactive p-1"
      >
        {(Object.keys(materials) as Material[]).map((value) => (
          <Button
            key={value}
            aria-pressed={preference === value}
            onClick={() => select(value)}
            className={cn(
              "px-3 py-1.5 text-[0.8125rem]",
              preference === value
                ? "bg-brand text-on-brand hover:bg-brand"
                : "bg-transparent font-medium text-text-secondary hover:bg-bg-card-elevated hover:text-text-base",
            )}
          >
            {materials[value]}
          </Button>
        ))}
      </div>
    </section>
  );
}
