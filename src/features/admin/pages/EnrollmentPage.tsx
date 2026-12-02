import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, GraduationCap } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  FILTER_BAR,
  FILTER_FIELD,
  FILTER_LABEL,
  FILTER_INPUT,
  FILTER_TRIGGER,
  FILTER_SEARCH_ICON,
} from "@/constants/filter-bar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableSkeleton } from "@/components/loaders/TableSkeleton";
import { QueryError } from "@/components/errors/QueryError";
import { PageTransition } from "@/components/animations/PageTransition";
import { FilterActions } from "@/components/ui/filter-actions";

import { adminService } from "@/services/admin.service";
import { getErrorMessage } from "@/services/api";
import { useCourseOptions } from "@/hooks/useCourseOptions";
import { formatDate } from "@/utils/format";
import { ENROLLMENT_STATUSES, INSTITUTES, completionStatusLabel } from "@/constants/courses";
import { COLUMN_GROUPS, SUB_COLUMNS } from "@/constants/enrollment-table";
import type { EnrollmentStatus, Institute } from "@/types/common.types";
import type { Enrollment } from "@/types/admin.types";

function exportEnrollmentsCsv(items: Enrollment[]) {
  const headers = [
    "Name",
    "Email",
    "Phone",
    "Enrollment Status",
    "Institute",
    "Course",
    "Batch",
    "Trainer",
    "Start Date",
    "End Date",
    "Completion Status",
    "Total Fee",
    "Installment 1 Amount",
    "Installment 1 Date",
    "Installment 1 Mode",
    "Installment 2 Amount",
    "Installment 2 Date",
    "Installment 2 Mode",
    "Installment 3 Amount",
    "Installment 3 Date",
    "Installment 3 Mode",
    "Pending Amount",
    "Placement Status",
    "Company Name",
  ];

  const escape = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const fmtDate = (v?: string | null) => (v ? formatDate(v) : "");

  const rows = items.map((e) => {
    const paid =
      (Number(e.installment1_amount) || 0) +
      (Number(e.installment2_amount) || 0) +
      (Number(e.installment3_amount) || 0);
    const pending = (Number(e.total_fee) || 0) - paid;
    return [
      e.name,
      e.email,
      e.phone,
      e.enrollment_status,
      e.institute,
      e.course,
      e.batch,
      e.trainer,
      fmtDate(e.start_date),
      fmtDate(e.end_date),
      completionStatusLabel(e.completion_status),
      e.total_fee,
      e.installment1_amount ?? "",
      fmtDate(e.installment1_date),
      e.installment1_mode ?? "",
      e.installment2_amount ?? "",
      fmtDate(e.installment2_date),
      e.installment2_mode ?? "",
      e.installment3_amount ?? "",
      fmtDate(e.installment3_date),
      e.installment3_mode ?? "",
      pending,
      e.placement_status,
      e.company_name ?? "",
    ]
      .map(escape)
      .join(",");
  });

  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `enrollments_${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

import { TablePagination } from "@/components/ui/table-pagination";
import { usePagination } from "@/hooks/usePagination";
import { AddCandidateDialog } from "../components/AddCandidateDialog";
import { EditEnrollmentDialog } from "../components/EditEnrollmentDialog";
import { EnrollmentTableRow } from "../components/EnrollmentTableRow";
import { ProfileDialog } from "../components/ProfileDialog";
import { EvaluationDialog } from "../components/EvaluationDialog";


interface FilterConfig {
  key: string;
  placeholder: string;
  allLabel: string;
  width: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}

export default function EnrollmentPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  // State
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [filterInstitute, setFilterInstitute] = useState<string>(
    () => searchParams.get("institute") ?? "ALL",
  );
  const [filterCourse, setFilterCourse] = useState<string>(
    () => searchParams.get("course") ?? "",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editEnrollment, setEditEnrollment] = useState<Enrollment | null>(null);
  const [profileStudentId, setProfileStudentId] = useState<string | null>(null);
  const [evaluationStudentId, setEvaluationStudentId] = useState<string | null>(
    null,
  );
  const [filterCompletion, setFilterCompletion] = useState<string>(
    () => searchParams.get("completionStatus") ?? "ALL",
  );
  const [filterTrainer, setFilterTrainer] = useState<string>("ALL");
  const [filterYear, setFilterYear] = useState<string>("ALL");
  const [fromDate, setFromDate] = useState<string>(
    () => searchParams.get("fromDate") ?? "",
  );
  const [toDate, setToDate] = useState<string>(
    () => searchParams.get("toDate") ?? "",
  );

  // Clear drill-down query params from the URL once consumed into filters
  useEffect(() => {
    if (Array.from(searchParams.keys()).length > 0) {
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tableScrollRef = useRef<HTMLDivElement>(null);

  // Drag-to-scroll state
  const isDragging = useRef(false);
  const dragStartX = useRef(0);
  const dragStartY = useRef(0);
  const dragScrollLeft = useRef(0);
  const dragAxis = useRef<"none" | "horizontal">("none");

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    // Don't hijack clicks on buttons, links, inputs, selects
    const tag = (e.target as HTMLElement).closest("button, a, input, select, [role='menuitem']");
    if (tag) return;

    const el = tableScrollRef.current;
    if (!el) return;
    isDragging.current = true;
    dragAxis.current = "none";
    dragStartX.current = e.clientX;
    dragStartY.current = e.clientY;
    dragScrollLeft.current = el.scrollLeft;
  }, []);

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging.current) return;
    const dx = e.clientX - dragStartX.current;
    const dy = e.clientY - dragStartY.current;

    // Lock axis after 5px of movement
    if (dragAxis.current === "none" && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
      dragAxis.current = Math.abs(dx) > Math.abs(dy) ? "horizontal" : "none";
      if (dragAxis.current === "none") {
        // Vertical intent — stop dragging, let page scroll naturally
        isDragging.current = false;
        return;
      }
      const el = tableScrollRef.current!;
      el.style.cursor = "grabbing";
      el.style.userSelect = "none";
    }

    if (dragAxis.current !== "horizontal") return;
    e.preventDefault();
    const el = tableScrollRef.current!;
    el.scrollLeft = dragScrollLeft.current - dx;
  }, []);

  const onMouseUp = useCallback(() => {
    isDragging.current = false;
    dragAxis.current = "none";
    const el = tableScrollRef.current;
    if (el) {
      el.style.cursor = "grab";
      el.style.userSelect = "";
    }
  }, []);

  // Active filter tags
  const activeFilters: { label: string; onRemove: () => void }[] = [];
  if (filterStatus !== "ALL") {
    activeFilters.push({
      label: `Status: ${ENROLLMENT_STATUSES.find((s) => s.value === filterStatus)?.label ?? filterStatus}`,
      onRemove: () => setFilterStatus("ALL"),
    });
  }
  if (filterInstitute !== "ALL") {
    activeFilters.push({
      label: `Institute: ${filterInstitute}`,
      onRemove: () => setFilterInstitute("ALL"),
    });
  }
  if (filterCourse) {
    activeFilters.push({
      label: `Course: ${filterCourse}`,
      onRemove: () => setFilterCourse(""),
    });
  }
  if (filterCompletion !== "ALL") {
    const completionLabel =
      filterCompletion === "ACTIVE"
        ? "In Progress"
        : filterCompletion === "DROPOUT"
          ? "Dropout"
          : filterCompletion === "COMPLETED"
            ? "Completed"
            : filterCompletion;
    activeFilters.push({
      label: `Completion: ${completionLabel}`,
      onRemove: () => setFilterCompletion("ALL"),
    });
  }
  if (filterTrainer !== "ALL") {
    activeFilters.push({
      label: `Trainer: ${filterTrainer}`,
      onRemove: () => setFilterTrainer("ALL"),
    });
  }
  if (filterYear !== "ALL") {
    activeFilters.push({
      label: `Year: ${filterYear}`,
      onRemove: () => setFilterYear("ALL"),
    });
  }

  // Queries
  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: [
      "admin",
      "enrollments",
      filterStatus,
      filterInstitute,
      filterCourse,
      fromDate,
      toDate,
    ],
    queryFn: () =>
      adminService.getEnrollments({
        enrollment_status:
          filterStatus === "ALL"
            ? undefined
            : (filterStatus as EnrollmentStatus),
        institute:
          filterInstitute === "ALL"
            ? undefined
            : (filterInstitute as Institute),
        course: filterCourse || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        limit: 10000,
      }),
  });

  const createMutation = useMutation({
    mutationFn: (payload: Partial<Enrollment>) =>
      adminService.createEnrollment(payload),
    onSuccess: () => {
      toast.success("Candidate enrolled successfully");
      setAddDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["admin", "enrollments"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "enrollment-batches"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: Partial<Enrollment>;
    }) => {
      const result = await adminService.updateEnrollment(id, data);

      // Sync is_approved on the user when enrollment_status changes
      const enrollment = editEnrollment;
      if (enrollment?.student_id && data.enrollment_status) {
        if (data.enrollment_status === "APPROVED") {
          await adminService.approveStudent(enrollment.student_id);
        } else {
          await adminService.unapproveStudent(enrollment.student_id);
        }
      }

      return result;
    },
    onSuccess: () => {
      toast.success("Enrollment updated successfully");
      setEditEnrollment(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "enrollments"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "enrollment-batches"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminService.deleteEnrollment(id),
    onSuccess: () => {
      toast.success("Enrollment deleted successfully");
      queryClient.invalidateQueries({ queryKey: ["admin", "enrollments"] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  // Course filter options: the master ENROLLMENT list, plus any legacy course
  // names still present on records. Blank values are dropped — Radix throws on
  // a SelectItem with an empty value, which takes the whole dropdown down.
  const { options: masterCourses } = useCourseOptions("ENROLLMENT");
  const courses = useMemo(() => {
    const names = [...masterCourses, ...(data?.courses ?? [])]
      .map((c) => (c ?? "").trim())
      .filter(Boolean);
    return [...new Set(names)].sort();
  }, [masterCourses, data?.courses]);

  const allItems = useMemo(() => data?.items ?? [], [data?.items]);
  const years = useMemo(
    () =>
      [
        ...new Set(
          allItems
            .map((e) =>
              e.start_date
                ? new Date(e.start_date).getFullYear().toString()
                : "",
            )
            .filter(Boolean),
        ),
      ]
        .sort()
        .reverse(),
    [allItems],
  );

  // Memoized so opening a dialog (or any other state change) doesn't
  // re-filter every enrollment on each render.
  const { filteredItems, trainers } = useMemo(() => {
    let items = allItems;

    // Filter by completion status ("ACTIVE" includes both ACTIVE and IN_PROGRESS)
    if (filterCompletion !== "ALL") {
      if (filterCompletion === "ACTIVE") {
        items = items.filter(
          (e) =>
            e.completion_status === "ACTIVE" ||
            e.completion_status === "IN_PROGRESS",
        );
      } else {
        items = items.filter((e) => e.completion_status === filterCompletion);
      }
    }

    // Filter by year
    if (filterYear !== "ALL") {
      items = items.filter(
        (e) =>
          e.start_date &&
          new Date(e.start_date).getFullYear().toString() === filterYear,
      );
    }

    // Derive trainers AFTER completion/year filters so only relevant trainers appear
    const trainers = [
      ...new Set(items.map((e) => e.trainer).filter(Boolean)),
    ].sort();

    // Filter by trainer
    if (filterTrainer !== "ALL") {
      items = items.filter((e) => e.trainer === filterTrainer);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      items = items.filter((e) =>
        [
          e.name,
          e.email,
          e.phone,
          e.course,
          e.batch,
          e.trainer,
          e.institute,
          e.enrollment_status,
          completionStatusLabel(e.completion_status),
          e.placement_status,
          e.company_name,
        ]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(q)),
      );
    }

    return { filteredItems: items, trainers };
  }, [allItems, filterCompletion, filterYear, filterTrainer, searchQuery]);

  // Client-side pagination: only one page of rows is mounted at a time.
  // CSV export and the "Total" count still use the full filteredItems.
  const pagination = usePagination(
    filteredItems,
    [
      filterStatus,
      filterInstitute,
      filterCourse,
      filterCompletion,
      filterTrainer,
      filterYear,
      fromDate,
      toDate,
      searchQuery,
    ].join("|"),
  );
  const { pageItems: pagedItems, pageStart } = pagination;

  // Stable reference so memoized EnrollmentTableRow rows skip re-rendering
  const deleteEnrollment = deleteMutation.mutate;
  const handleDelete = useCallback(
    (id: string) => deleteEnrollment(id),
    [deleteEnrollment],
  );

  // Build filter configs for data-driven rendering
  const filters: FilterConfig[] = [
    {
      key: "status",
      placeholder: "Status",
      allLabel: "All Status",
      width: "w-[130px]",
      value: filterStatus,
      onChange: setFilterStatus,
      options: ENROLLMENT_STATUSES.map((s) => ({
        value: s.value,
        label: s.label,
      })),
    },
    {
      key: "institute",
      placeholder: "Institute",
      allLabel: "All Institutes",
      width: "w-[130px]",
      value: filterInstitute,
      onChange: setFilterInstitute,
      options: INSTITUTES.map((inst) => ({ value: inst, label: inst })),
    },
    {
      key: "course",
      placeholder: "Course",
      allLabel: "All Courses",
      width: "w-[150px]",
      value: filterCourse || "ALL",
      onChange: (v) => setFilterCourse(v === "ALL" ? "" : v),
      options: courses.map((c) => ({ value: c, label: c })),
    },
    {
      key: "completion",
      placeholder: "Completion",
      allLabel: "All Students",
      width: "w-[150px]",
      value: filterCompletion,
      onChange: setFilterCompletion,
      options: [
        { value: "ACTIVE", label: "In Progress" },
        { value: "COMPLETED", label: "Completed" },
        { value: "DROPOUT", label: "Dropout" },
      ],
    },
    {
      key: "trainer",
      placeholder: "Trainer",
      allLabel: "All Trainers",
      width: "w-[150px]",
      value: filterTrainer,
      onChange: setFilterTrainer,
      options: trainers.map((t) => ({ value: t, label: t })),
    },
    {
      key: "year",
      placeholder: "Year",
      allLabel: "All Years",
      width: "w-[120px]",
      value: filterYear,
      onChange: setFilterYear,
      options: years.map((y) => ({ value: y, label: y })),
    },
  ];

  if (isError) {
    return <QueryError error={error} onRetry={() => refetch()} />;
  }

  return (
    <PageTransition>
      <div className="space-y-4">
        {/* ================================================================ */}
        {/* Page Header */}
        {/* ================================================================ */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 p-2.5 shadow-md shadow-blue-200/50">
              <GraduationCap className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Enrollment Hub
              </h1>
              <p className="text-sm text-muted-foreground">
                Monitoring student records and financial health ·{" "}
                <span className="font-semibold text-foreground">
                  {filteredItems.length} students
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <FilterActions
              onReset={() => {
                setFilterStatus("ALL");
                setFilterInstitute("ALL");
                setFilterCourse("");
                setFilterCompletion("ALL");
                setFilterTrainer("ALL");
                setFilterYear("ALL");
                setFromDate("");
                setToDate("");
                setSearchQuery("");
              }}
              onRefresh={() => refetch()}
              isFetching={isRefetching}
              onExport={
                filteredItems.length
                  ? () => {
                      exportEnrollmentsCsv(filteredItems);
                      toast.success("CSV exported");
                    }
                  : undefined
              }
            />
            <Button
              size="sm"
              onClick={() => setAddDialogOpen(true)}
              className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-200/50 hover:from-blue-600 hover:to-indigo-700"
            >
              <Plus className="mr-2 h-4 w-4" />
              New Enrollment
            </Button>
          </div>
        </div>

        {/* ================================================================ */}
        {/* Active Filters + Actions Bar */}
        {/* ================================================================ */}
        <div
          className={`${FILTER_BAR} rounded-lg border border-blue-200/60 bg-gradient-to-r from-blue-100 to-indigo-100 px-4 py-3`}
        >
          {(
            [
              { key: "from", label: "From Date", value: fromDate, set: setFromDate },
              { key: "to", label: "To Date", value: toDate, set: setToDate },
            ] as const
          ).map((d) => (
            <div key={d.key} className={`${FILTER_FIELD} min-w-32`}>
              <Label className={FILTER_LABEL}>{d.label}</Label>
              <Input
                type="date"
                value={d.value}
                onChange={(e) => d.set(e.target.value)}
                className={FILTER_INPUT}
              />
            </div>
          ))}
          <div className={`${FILTER_FIELD} min-w-32`}>
            <Label className={FILTER_LABEL}>Search</Label>
            <div className="relative">
              <Search className={FILTER_SEARCH_ICON} />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className={`${FILTER_INPUT} pl-7`}
              />
            </div>
          </div>
          {filters.map((f) => (
            <div key={f.key} className={`${FILTER_FIELD} min-w-24`}>
              <Label className={FILTER_LABEL}>{f.placeholder}</Label>
              <Select value={f.value} onValueChange={f.onChange}>
                <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                  <SelectValue placeholder={f.placeholder} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{f.allLabel}</SelectItem>
                  {f.options.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>

        {/* ================================================================ */}
        {/* Grouped Column Table */}
        {/* ================================================================ */}
        {isLoading ? (
          <TableSkeleton rows={8} columns={12} />
        ) : (
          <>
            <Card className="overflow-hidden border-blue-200/60">
              <CardContent className="p-0">
                <div
                  ref={tableScrollRef}
                  onMouseDown={onMouseDown}
                  onMouseMove={onMouseMove}
                  onMouseUp={onMouseUp}
                  onMouseLeave={onMouseUp}
                  className="overflow-x-auto cursor-grab [&_[data-slot=table-container]]:overflow-visible"
                >
                  <Table className="min-w-[2800px]">
                    <TableHeader>
                      {/* Row 1: Group headers */}
                      <TableRow className="border-b-0">
                        {/* S.No (sticky) */}
                        <TableHead
                          rowSpan={2}
                          className="sticky left-0 z-20 border-r border-border bg-muted text-xs font-bold uppercase tracking-wider align-bottom w-[60px] text-center"
                        >
                          S.No
                        </TableHead>
                        {/* Actions group (Edit + Delete) */}
                        {(() => {
                          const actions = COLUMN_GROUPS[0];
                          return (
                            <TableHead
                              key={actions.label}
                              colSpan={actions.colSpan}
                              className={`text-center border-x border-border text-xs font-bold uppercase tracking-wider ${actions.color}`}
                            >
                              <div className="flex items-center justify-center gap-1.5 py-1">
                                <actions.icon className="h-3.5 w-3.5" />
                                {actions.label}
                              </div>
                            </TableHead>
                          );
                        })()}
                        {/* Full Name standalone (sticky, spans both header rows) */}
                        <TableHead
                          rowSpan={2}
                          className="sticky left-[60px] z-20 border-x border-border bg-blue-50 text-blue-600 text-xs font-bold uppercase tracking-wider align-bottom w-[180px]"
                        >
                          Full Name
                        </TableHead>
                        {/* Remaining groups */}
                        {COLUMN_GROUPS.slice(1).map((group) => (
                          <TableHead
                            key={group.label}
                            colSpan={group.colSpan}
                            className={`text-center border-x border-border text-xs font-bold uppercase tracking-wider ${group.color}`}
                          >
                            <div className="flex items-center justify-center gap-1.5 py-1">
                              <group.icon className="h-3.5 w-3.5" />
                              {group.label}
                            </div>
                          </TableHead>
                        ))}
                      </TableRow>

                      {/* Row 2: Sub-column headers */}
                      <TableRow>
                        {SUB_COLUMNS.map((col, i) => (
                          <TableHead
                            key={i}
                            className={`text-xs ${col.bg} ${col.extra ?? ""}`}
                          >
                            {col.label}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {pagedItems.length > 0 ? (
                        pagedItems.map((enrollment, index) => (
                          <EnrollmentTableRow
                            key={enrollment.id}
                            enrollment={enrollment}
                            index={pageStart + index}
                            onEdit={setEditEnrollment}
                            onDelete={handleDelete}
                            onViewProfile={setProfileStudentId}
                            onViewEvaluation={setEvaluationStudentId}
                          />
                        ))
                      ) : (
                        <TableRow>
                          <TableCell
                            colSpan={37}
                            className="py-12 text-center text-muted-foreground"
                          >
                            No enrollments found matching your criteria.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            <TablePagination {...pagination} />
          </>
        )}

        {/* ================================================================ */}
        {/* Dialogs */}
        {/* ================================================================ */}
        <AddCandidateDialog
          open={addDialogOpen}
          onOpenChange={setAddDialogOpen}
          onSubmit={(payload) => createMutation.mutate(payload)}
          isPending={createMutation.isPending}
        />

        <EditEnrollmentDialog
          enrollment={editEnrollment}
          open={!!editEnrollment}
          onOpenChange={(open) => {
            if (!open) setEditEnrollment(null);
          }}
          onSubmit={(id, data) => updateMutation.mutate({ id, data })}
          isPending={updateMutation.isPending}
        />

        <ProfileDialog
          studentId={profileStudentId || ""}
          open={!!profileStudentId}
          onOpenChange={(open) => {
            if (!open) setProfileStudentId(null);
          }}
        />

        <EvaluationDialog
          studentId={evaluationStudentId || ""}
          open={!!evaluationStudentId}
          onOpenChange={(open) => {
            if (!open) setEvaluationStudentId(null);
          }}
        />
      </div>
    </PageTransition>
  );
}
