import type { CvStatusFilter } from "@/types/admin.types";

/** CV Status filter on the Candidate and Placement reports. */
export const CV_STATUS_FILTERS: { value: CvStatusFilter; label: string }[] = [
  { value: "PRESENT", label: "Present" },
  { value: "MISSING", label: "Missing" },
];
