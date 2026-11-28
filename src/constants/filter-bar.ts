/**
 * Compact filter bar shared by the admin list and report pages: 32px controls
 * with 12px text. Fields try to fit one row: each stretches to share the space
 * (flex-1) between a per-field min-width and max-w-48 (192px), and the row wraps when
 * the minimums no longer fit. The max keeps a bar with only a few filters from
 * stretching them across the whole screen.
 * Labels are bold and values a little lighter, so the two read apart.
 */
export const FILTER_BAR = "flex flex-wrap items-end gap-2";
export const FILTER_FIELD = "min-w-0 max-w-48 flex-1 space-y-1";
export const FILTER_LABEL = "text-xs font-semibold whitespace-nowrap";
export const FILTER_INPUT =
  "h-8 w-full px-2 text-xs md:text-xs text-foreground/70";
export const FILTER_TRIGGER = "w-full px-2 text-xs text-foreground/70";
/** Search icon positioned for FILTER_INPUT (pair with `pl-7` on the input). */
export const FILTER_SEARCH_ICON =
  "absolute left-2 top-2.5 h-3.5 w-3.5 text-muted-foreground";
