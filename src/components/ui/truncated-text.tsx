import type { ReactNode } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * One line of text cut off at `maxWidth` (use `ch` for "about N characters"),
 * with the full value in a tooltip on hover. Needs a TooltipProvider above it
 * (the dense tables wrap their DataTable in one).
 */
export function TruncatedText({
  text,
  maxWidth,
  className,
  tooltip,
}: {
  text: string;
  maxWidth: string;
  className?: string;
  /** Tooltip content when it should differ from `text`. */
  tooltip?: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn("block truncate", className)} style={{ maxWidth }}>
          {text}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-sm whitespace-pre-wrap">
        {tooltip ?? text}
      </TooltipContent>
    </Tooltip>
  );
}
