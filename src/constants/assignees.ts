/**
 * Filter value for "no one assigned". Must match UNASSIGNED in the backend's
 * enquiry.repository.js. Real names never start with "__".
 */
export const UNASSIGNED_FILTER = "__none__";

/** Query key shared by every screen that reads the Assigned To names. */
export const ASSIGNEES_QUERY_KEY = ["admin", "assignees"] as const;
