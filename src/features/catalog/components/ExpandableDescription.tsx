import { useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

interface ExpandableDescriptionProps {
  text: string;
  className: string;
}

export function ExpandableDescription({ text, className }: ExpandableDescriptionProps) {
  const id = useId();
  const fullText = useRef<HTMLParagraphElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const element = fullText.current;
    if (!element) return;
    const measure = () => {
      const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight);
      const exceedsLimit = element.getBoundingClientRect().height > lineHeight * 3 + 1;
      setOverflowing(exceedsLimit);
      if (!exceedsLimit) setExpanded(false);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text]);

  return (
    <>
      <div
        className={cn(
          "relative overflow-hidden leading-relaxed whitespace-pre-line wrap-anywhere",
          className,
        )}
      >
        <p ref={fullText} aria-hidden="true" className="invisible absolute inset-x-0 top-0">
          {text}
        </p>
        <p id={id} className={expanded ? undefined : "line-clamp-3"}>
          {text}
        </p>
      </div>
      {overflowing && (
        <Button
          variant="icon"
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="mt-1 h-auto w-auto text-xs font-bold hover:bg-transparent"
        >
          {expanded ? "收起简介" : "展开全部"}
        </Button>
      )}
    </>
  );
}
