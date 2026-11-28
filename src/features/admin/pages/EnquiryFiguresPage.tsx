import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { BarChart3 } from "lucide-react";

import { ROUTES } from "@/constants/routes";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/loaders/TableSkeleton";
import { QueryError } from "@/components/errors/QueryError";
import { PageTransition } from "@/components/animations/PageTransition";
import { FilterActions } from "@/components/ui/filter-actions";

import { adminService } from "@/services/admin.service";
import {
  DEMO_STATUSES,
  ENQUIRY_TYPES,
  INSTITUTES,
  LEAD_STATUSES,
  MONTHS,
} from "@/constants/courses";
import { ASSIGNEES_QUERY_KEY, UNASSIGNED_FILTER } from "@/constants/assignees";
import type { EnrollmentFigureRow } from "@/types/admin.types";
import {
  FILTER_BAR,
  FILTER_FIELD,
  FILTER_LABEL,
  FILTER_TRIGGER,
} from "@/constants/filter-bar";

const INSTITUTE_OPTIONS = ["Combined", ...INSTITUTES] as const;
const LEAD_STATUS_OPTIONS = [
  { value: "All", label: "All" },
  ...LEAD_STATUSES,
] as const;
const DEMO_STATUS_OPTIONS = [
  { value: "All", label: "All" },
  ...DEMO_STATUSES,
] as const;
const ENQUIRY_TYPE_OPTIONS = [
  { value: "All", label: "All" },
  ...ENQUIRY_TYPES,
] as const;
const STARRED_OPTIONS = [
  { value: "All", label: "All" },
  { value: "true", label: "Starred only" },
] as const;

export default function EnquiryFiguresPage() {
  const navigate = useNavigate();
  const currentYear = new Date().getFullYear();
  const [institute, setInstitute] = useState<string>("Combined");
  const [year, setYear] = useState(currentYear);
  const [leadStatus, setLeadStatus] = useState<string>("All");
  const [demoStatus, setDemoStatus] = useState<string>("All");
  const [enquiryType, setEnquiryType] = useState<string>("All");
  const [starred, setStarred] = useState<string>("All");
  const [assignedTo, setAssignedTo] = useState<string>("All");

  const { data: assignees } = useQuery({
    queryKey: ASSIGNEES_QUERY_KEY,
    queryFn: adminService.getAssignees,
  });

  const drillDown = useCallback(
    (course: string | null, month: string | null) => {
      const params = new URLSearchParams();
      if (institute !== "Combined") params.set("institute", institute);
      if (course && course !== "Total") params.set("course", course);
      if (leadStatus !== "All") params.set("leadStatus", leadStatus);
      if (demoStatus !== "All") params.set("demoStatus", demoStatus);
      if (enquiryType !== "All") params.set("enquiryType", enquiryType);
      if (starred === "true") params.set("starred", "true");
      if (assignedTo !== "All") params.set("assignedTo", assignedTo);
      if (month) {
        const monthIdx = MONTHS.indexOf(month as (typeof MONTHS)[number]);
        const lastDay = new Date(year, monthIdx + 1, 0).getDate();
        const mm = String(monthIdx + 1).padStart(2, "0");
        params.set("fromDate", `${year}-${mm}-01`);
        params.set(
          "toDate",
          `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
        );
      } else {
        params.set("fromDate", `${year}-01-01`);
        params.set("toDate", `${year}-12-31`);
      }
      navigate(`${ROUTES.ADMIN_ENQUIRY}?${params.toString()}`);
    },
    [
      navigate,
      institute,
      year,
      leadStatus,
      demoStatus,
      enquiryType,
      starred,
      assignedTo,
    ],
  );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      "admin",
      "reports",
      "enquiry-figures",
      institute,
      year,
      leadStatus,
      demoStatus,
      enquiryType,
      starred,
      assignedTo,
    ],
    queryFn: () =>
      adminService.getEnquiryFigures(
        institute,
        year,
        leadStatus,
        demoStatus,
        enquiryType,
        starred === "true",
        assignedTo,
      ),
  });

  const years = Array.from({ length: 5 }, (_, i) => currentYear - i);

  const tableData = useMemo(() => {
    if (!data?.length) return [];
    const totalRow: EnrollmentFigureRow = {
      course: "Total",
      monthlyData: {},
      total: 0,
    };
    for (const row of data) {
      totalRow.total += row.total ?? 0;
      for (const month of MONTHS) {
        totalRow.monthlyData[month] =
          (totalRow.monthlyData[month] ?? 0) + (row.monthlyData?.[month] ?? 0);
      }
    }
    return [...data, totalRow];
  }, [data]);

  const columns: ColumnDef<EnrollmentFigureRow>[] = useMemo(
    () => [
      {
        accessorKey: "course",
        header: "Course",
        cell: ({ row, getValue }) => {
          const isTotal = row.original.course === "Total";
          return (
            <span className={isTotal ? "font-bold" : "font-medium"}>
              {getValue<string>()}
            </span>
          );
        },
      },
      ...MONTHS.map(
        (month): ColumnDef<EnrollmentFigureRow> => ({
          id: month,
          header: () => <span className="block text-center">{month}</span>,
          accessorFn: (row) => row.monthlyData?.[month] ?? 0,
          cell: ({ row, getValue }) => {
            const isTotal = row.original.course === "Total";
            const val = getValue<number>();
            if (!val) {
              return <span className="block text-center" />;
            }
            return (
              <button
                type="button"
                onClick={() => drillDown(row.original.course, month)}
                className={`block w-full text-center text-amber-700 hover:underline ${
                  isTotal ? "font-bold" : ""
                }`}
              >
                {val}
              </button>
            );
          },
        }),
      ),
      {
        accessorKey: "total",
        header: () => (
          <span className="block text-center font-bold">Total (YTD)</span>
        ),
        cell: ({ row, getValue }) => {
          const val = getValue<number>();
          if (!val) {
            return (
              <span className="block text-center font-bold">{val}</span>
            );
          }
          return (
            <button
              type="button"
              onClick={() => drillDown(row.original.course, null)}
              className="block w-full text-center font-bold text-amber-700 hover:underline"
            >
              {val}
            </button>
          );
        },
      },
    ],
    [drillDown],
  );

  if (isError) {
    return <QueryError error={error} onRetry={refetch} />;
  }

  return (
    <PageTransition>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 p-2.5 shadow-md shadow-amber-200/50">
              <BarChart3 className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">Enquiry Figures</h2>
              <p className="text-sm text-muted-foreground">
                Monthly enquiry breakdown by course
              </p>
            </div>
          </div>
          <FilterActions
            onReset={() => {
              setInstitute("Combined");
              setYear(currentYear);
              setLeadStatus("All");
              setDemoStatus("All");
              setEnquiryType("All");
              setStarred("All");
              setAssignedTo("All");
            }}
            onRefresh={() => refetch()}
            isFetching={isLoading}
          />
        </div>

        <div className={`${FILTER_BAR} rounded-md border border-amber-200/60 bg-gradient-to-r from-amber-100 to-orange-100 px-4 py-3`}>
          <div className={`${FILTER_FIELD} min-w-32`}>
            <Label className={FILTER_LABEL}>Institute</Label>
            <Select value={institute} onValueChange={setInstitute}>
              <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INSTITUTE_OPTIONS.map((i) => (
                  <SelectItem key={i} value={i}>
                    {i}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={`${FILTER_FIELD} min-w-32`}>
            <Label className={FILTER_LABEL}>Year</Label>
            <Select
              value={String(year)}
              onValueChange={(v) => setYear(Number(v))}
            >
              <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={`${FILTER_FIELD} min-w-32`}>
            <Label className={FILTER_LABEL}>Lead Status</Label>
            <Select value={leadStatus} onValueChange={setLeadStatus}>
              <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEAD_STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={`${FILTER_FIELD} min-w-32`}>
            <Label className={FILTER_LABEL}>Demo Status</Label>
            <Select value={demoStatus} onValueChange={setDemoStatus}>
              <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEMO_STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={`${FILTER_FIELD} min-w-32`}>
            <Label className={FILTER_LABEL}>Enquiry Type</Label>
            <Select value={enquiryType} onValueChange={setEnquiryType}>
              <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ENQUIRY_TYPE_OPTIONS.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={`${FILTER_FIELD} min-w-32`}>
            <Label className={FILTER_LABEL}>Starred</Label>
            <Select value={starred} onValueChange={setStarred}>
              <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STARRED_OPTIONS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={`${FILTER_FIELD} min-w-32`}>
            <Label className={FILTER_LABEL}>Assigned To</Label>
            <Select value={assignedTo} onValueChange={setAssignedTo}>
              <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All</SelectItem>
                <SelectItem value={UNASSIGNED_FILTER}>Unassigned</SelectItem>
                {(assignees ?? []).map((a) => (
                  <SelectItem key={a.id} value={a.user_id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <TableSkeleton rows={6} columns={14} />
        ) : (
          <Card className="border-amber-200/60 overflow-hidden">
            <CardContent className="overflow-x-auto p-0">
              <DataTable
                columns={columns}
                data={tableData}
                pageSize={50}
                emptyMessage="No data available"
                headerClassName="bg-gradient-to-r from-amber-500 to-orange-600"
              />
            </CardContent>
          </Card>
        )}
      </div>
    </PageTransition>
  );
}
