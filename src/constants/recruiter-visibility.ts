import type { HrPortalFilter, RecruiterHiddenReason } from "@/types/admin.types";

/** Why an admin excluded a student from the HR (recruiter) portal. */
export const RECRUITER_HIDDEN_REASONS: {
  value: RecruiterHiddenReason;
  label: string;
}[] = [
  // New students start here until an admin includes them
  { value: "NOT_READY", label: "Not ready yet" },
  { value: "PLACED", label: "Placed" },
  { value: "NOT_LOOKING", label: "Not looking for a job" },
  { value: "NOT_RESPONDING", label: "Not responding" },
  { value: "OTHER", label: "Other" },
];

export const RECRUITER_HIDDEN_REASON_LABELS = Object.fromEntries(
  RECRUITER_HIDDEN_REASONS.map((r) => [r.value, r.label]),
) as Record<RecruiterHiddenReason, string>;

export const HR_PORTAL_FILTERS: { value: HrPortalFilter; label: string }[] = [
  { value: "INCLUDED", label: "Included" },
  { value: "EXCLUDED", label: "Excluded" },
];

/** The fields every report row needs to show its HR portal status. */
export interface HrPortalRow {
  isApproved: boolean;
  recruiterHiddenReason: RecruiterHiddenReason | null;
  recruiterHiddenAt: string | null;
}

export type HrPortalStatus =
  | { kind: "INCLUDED" }
  | { kind: "EXCLUDED"; reason: RecruiterHiddenReason }
  | { kind: "NOT_APPROVED" };

/**
 * Whether recruiters can see this student. Mirrors the backend rule in
 * recruiter.repository findCandidates: login approved and not excluded
 * (dropouts never reach these reports).
 */
export function getHrPortalStatus(row: HrPortalRow): HrPortalStatus {
  if (row.recruiterHiddenReason) {
    return { kind: "EXCLUDED", reason: row.recruiterHiddenReason };
  }
  if (!row.isApproved) return { kind: "NOT_APPROVED" };
  return { kind: "INCLUDED" };
}

export function hrPortalText(row: HrPortalRow) {
  const s = getHrPortalStatus(row);
  if (s.kind === "INCLUDED") return "Included";
  if (s.kind === "EXCLUDED") {
    return `Excluded (${RECRUITER_HIDDEN_REASON_LABELS[s.reason] ?? s.reason})`;
  }
  return "Not approved";
}
