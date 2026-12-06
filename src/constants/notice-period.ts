/** Notice period choices, in days (0 = immediate). Mirrors the backend list. */
export const NOTICE_PERIOD_OPTIONS = [
  { value: 0, label: "Immediate" },
  { value: 15, label: "15 days" },
  { value: 30, label: "30 days" },
  { value: 60, label: "60 days" },
  { value: 90, label: "90 days" },
] as const;

export const NOTICE_PERIOD_DAYS = NOTICE_PERIOD_OPTIONS.map((o) => o.value) as number[];

export function noticePeriodLabel(days: number | null | undefined) {
  if (days === null || days === undefined) return "-";
  return NOTICE_PERIOD_OPTIONS.find((o) => o.value === days)?.label ?? `${days} days`;
}

/** Current CTC is stored in lakhs per annum, e.g. 4.5 → "4.5 LPA". */
export function formatCtc(lpa: number | null | undefined) {
  if (lpa === null || lpa === undefined) return "-";
  return `${Number(lpa)} LPA`;
}
