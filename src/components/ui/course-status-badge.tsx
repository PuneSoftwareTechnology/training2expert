import { courseStatusLabel, isCourseCompleted } from "@/constants/course-status";

/** "In Progress" / "Completed" pill used across the placement-side reports. */
export function CourseStatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="text-muted-foreground">-</span>;
  const color = isCourseCompleted(status)
    ? "border-green-200 bg-green-50 text-green-700"
    : "border-blue-200 bg-blue-50 text-blue-700";
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${color}`}
    >
      {courseStatusLabel(status)}
    </span>
  );
}
