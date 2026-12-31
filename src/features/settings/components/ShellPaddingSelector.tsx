import { CircleQuestionMark } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useShellPadding } from "../hooks/use-shell-padding";

export function ShellPaddingSelector() {
  const removePadding = useShellPadding((state) => state.removePadding);
  const setRemovePadding = useShellPadding((state) => state.setRemovePadding);

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 py-5">
      <div className="flex items-center gap-1">
        <h2>
          <Label
            htmlFor="remove-shell-padding-switch"
            className="cursor-pointer text-[0.9375rem] font-bold text-text-base"
          >
            移除边距
          </Label>
        </h2>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="icon" aria-label="移除边距说明" className="size-6">
                <CircleQuestionMark aria-hidden="true" className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent className="max-w-[min(20rem,85vw)] rounded-[var(--radius-overlay)] px-3 py-2 leading-relaxed">
              移除界面四周及各面板之间的边距，使各区域紧密贴合显示。
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      <Switch
        id="remove-shell-padding-switch"
        checked={removePadding}
        onCheckedChange={setRemovePadding}
      />
    </section>
  );
}
