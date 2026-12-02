import type { CourseStatusFilter } from "@/types/admin.types";

/**
 * Course Status shown on the Candidate, Placement, recruiter and Recruiter
 * Shortlist reports. Dropouts never appear there, so anything not Completed
 * (ACTIVE in the DB) is "In Progress".
 */
export const COURSE_STATUS_FILTERS: { value: CourseStatusFilter; label: string }[] = [
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "COMPLETED", label: "Completed" },
];

export function isCourseCompleted(completionStatus: string | null | undefined) {
  return completionStatus === "COMPLETED";
}

export function courseStatusLabel(completionStatus: string | null | undefined) {
  if (!completionStatus) return "-";
  return isCourseCompleted(completionStatus) ? "Completed" : "In Progress";
}
