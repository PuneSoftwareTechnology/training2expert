import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { IndianRupee, Search, Info } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, SortableHeader } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/loaders/TableSkeleton";
import { QueryError } from "@/components/errors/QueryError";
import { PageTransition } from "@/components/animations/PageTransition";
import { FilterActions } from "@/components/ui/filter-actions";

import { adminService } from "@/services/admin.service";
import { formatCurrency } from "@/utils/format";
import { FEE_DUE_FILTERS, completionStatusLabel } from "@/constants/courses";
import {
  FILTER_BAR,
  FILTER_FIELD,
  FILTER_LABEL,
  FILTER_INPUT,
  FILTER_TRIGGER,
  FILTER_SEARCH_ICON,
} from "@/constants/filter-bar";
import { cn } from "@/lib/utils";

import type { FeeDueRow } from "@/types/admin.types";

const columns: ColumnDef<FeeDueRow>[] = [
  {
    id: "sno",
    header: "S.No",
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.index + 1}</span>
    ),
    enableSorting: false,
  },
  {
    accessorKey: "completionStatus",
    header: "Status",
    cell: ({ getValue }) => {
      const status = getValue<string>();
      const variant =
        status === "COMPLETED"
          ? ("success" as const)
          : status === "ACTIVE"
            ? ("default" as const)
            : ("warning" as const);
      return <Badge variant={variant}>{completionStatusLabel(status)}</Badge>;
    },
  },
  {
    accessorKey: "name",
    header: ({ column }) => (
      <SortableHeader column={column} title="Candidate" />
    ),
    cell: ({ getValue }) => (
      <span className="font-medium">{getValue<string>()}</span>
    ),
  },
  {
    accessorKey: "institute",
    header: "Institute",
    cell: ({ getValue }) => (
      <Badge variant="outline" className="font-medium">
        {getValue<string>()}
      </Badge>
    ),
  },
  { accessorKey: "course", header: "Course" },
  {
    accessorKey: "batch",
    header: "Batch",
    cell: ({ getValue }) => {
      const batch = getValue<string | null>();
      return batch ? (
        <span>{batch}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    },
  },
  {
    accessorKey: "trainer",
    header: "Trainer",
    cell: ({ getValue }) => {
      const trainer = getValue<string | null>();
      return trainer ? (
        <span>{trainer}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    },
  },
  { accessorKey: "phone", header: "Phone No" },
  {
    accessorKey: "totalFee",
    header: ({ column }) => (
      <div className="text-right">
        <SortableHeader column={column} title="Total Fees" />
      </div>
    ),
    cell: ({ getValue }) => (
      <span className="block text-right">
        {formatCurrency(getValue<number>())}
      </span>
    ),
  },
  {
    accessorKey: "paidAmount",
    header: ({ column }) => (
      <div className="text-right">
        <SortableHeader column={column} title="Paid Amt" />
      </div>
    ),
    cell: ({ getValue }) => (
      <span className="block text-right text-green-600 font-medium">
        {formatCurrency(Number(getValue<number>()))}
      </span>
    ),
  },
  {
    accessorKey: "pendingAmount",
    header: ({ column }) => (
      <div className="text-right">
        <SortableHeader column={column} title="Pending Amt" />
      </div>
    ),
    cell: ({ getValue }) => (
      <span className="block text-right font-semibold text-destructive">
        {formatCurrency(Number(getValue<number>()))}
      </span>
    ),
  },
  {
    accessorKey: "daysSinceLastPayment",
    header: ({ column }) => (
      <div className="text-right">
        <SortableHeader column={column} title="No of Days" />
      </div>
    ),
    cell: ({ getValue }) => {
      const days = getValue<number>();
      return (
        <span
          className={cn(
            "block text-right font-semibold",
            days > 90
              ? "text-destructive"
              : days > 60
                ? "text-orange-600"
                : days > 30
                  ? "text-yellow-600"
                  : "text-muted-foreground",
          )}
        >
          {days}
        </span>
      );
    },
  },
];

export default function FeeDuesPage() {
  const [daysFilter, setDaysFilter] = useState<string | null>(null);
  const [trainerFilter, setTrainerFilter] = useState<string>("ALL");
  const [batchFilter, setBatchFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "reports", "fee-dues"],
    queryFn: () => adminService.getFeeDuesReport({ limit: 100 }),
  });

  const allRows = useMemo(
    () =>
      (data?.items ?? []).filter((r) => r.completionStatus !== "DROPOUT"),
    [data?.items],
  );

  const trainers = useMemo(
    () =>
      [...new Set(allRows.map((r) => r.trainer).filter(Boolean))].sort() as string[],
    [allRows],
  );

  const batches = useMemo(
    () =>
      [...new Set(allRows.map((r) => r.batch).filter(Boolean))].sort() as string[],
    [allRows],
  );

  const filteredData = useMemo(() => {
    if (!allRows.length) return [];
    let rows = allRows;
    if (daysFilter !== null) {
      const bucket = FEE_DUE_FILTERS.find((f) => f.value === daysFilter);
      if (bucket) {
        rows = rows.filter(
          (r) =>
            r.daysSinceLastPayment >= bucket.min &&
            r.daysSinceLastPayment <= bucket.max,
        );
      }
    }
    if (trainerFilter !== "ALL") {
      rows = rows.filter((r) => r.trainer === trainerFilter);
    }
    if (batchFilter !== "ALL") {
      rows = rows.filter((r) => r.batch === batchFilter);
    }
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      rows = rows.filter((r) => r.name.toLowerCase().includes(term));
    }
    return rows;
  }, [allRows, daysFilter, trainerFilter, batchFilter, search]);

  const summary = useMemo(() => {
    if (filteredData.length === 0) return { count: 0, totalPending: 0 };
    const totalPending = filteredData.reduce(
      (sum, r) => sum + Number(r.pendingAmount),
      0,
    );
    return { count: filteredData.length, totalPending };
  }, [filteredData]);

  const downloadCsv = () => {
    if (filteredData.length === 0) return;
    const headers = [
      "Status",
      "Candidate",
      "Institute",
      "Course",
      "Batch",
      "Trainer",
      "Phone No",
      "Total Fees",
      "Paid Amt",
      "Pending Amt",
      "No of Days",
    ];
    const rows = filteredData.map((r) => [
      completionStatusLabel(r.completionStatus),
      r.name,
      r.institute,
      r.course,
      r.batch ?? "",
      r.trainer ?? "",
      r.phone,
      Number(r.totalFee),
      Number(r.paidAmount),
      Number(r.pendingAmount),
      r.daysSinceLastPayment,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((v) => `"${v}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fee-dues-report${daysFilter ? `-${daysFilter}` : ""}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isError) {
    return <QueryError error={error} onRetry={refetch} />;
  }

  return (
    <PageTransition>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-rose-500 to-red-600 p-2.5 shadow-md shadow-rose-200/50">
              <IndianRupee className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight">
                Fee Dues Report
              </h2>
              <p className="text-sm text-muted-foreground">
                Students with pending fee payments
                {!isLoading && data && (
                  <>
                    {" · "}
                    <span className="font-semibold text-foreground">
                      {summary.count} students
                    </span>
                    {" · "}
                    <span className="font-semibold text-destructive">
                      {formatCurrency(summary.totalPending)} pending
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
          <FilterActions
            onReset={() => {
              setDaysFilter(null);
              setTrainerFilter("ALL");
              setBatchFilter("ALL");
              setSearch("");
            }}
            onRefresh={() => refetch()}
            isFetching={isLoading}
            onExport={
              filteredData.length > 0 ? downloadCsv : undefined
            }
          />
        </div>

        {/* Filters: same compact one-row bar as the Enquiry page; wraps on
            small screens. */}
        <div
          className={`${FILTER_BAR} rounded-md border border-rose-200/60 bg-gradient-to-r from-rose-100 to-red-100 px-4 py-3`}
        >
          <div className="space-y-1">
            <Label className={FILTER_LABEL}>Due</Label>
            <div className="flex flex-wrap gap-1">
              <Button
                variant={daysFilter === null ? "default" : "outline"}
                size="sm"
                className="h-8 px-2.5 text-xs"
                onClick={() => setDaysFilter(null)}
              >
                All
              </Button>
              {FEE_DUE_FILTERS.map((filter) => (
                <Button
                  key={filter.value}
                  variant={daysFilter === filter.value ? "default" : "outline"}
                  size="sm"
                  className="h-8 px-2.5 text-xs"
                  onClick={() => setDaysFilter(filter.value)}
                >
                  {filter.label}
                </Button>
              ))}
            </div>
          </div>
          <div className={`${FILTER_FIELD} min-w-28`}>
            <Label className={FILTER_LABEL}>Trainer</Label>
            <Select value={trainerFilter} onValueChange={setTrainerFilter}>
              <SelectTrigger size="sm" className={`${FILTER_TRIGGER} bg-white`}>
                <SelectValue placeholder="All Trainers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Trainers</SelectItem>
                {trainers.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={`${FILTER_FIELD} min-w-28`}>
            <Label className={FILTER_LABEL}>Batch</Label>
            <Select value={batchFilter} onValueChange={setBatchFilter}>
              <SelectTrigger size="sm" className={`${FILTER_TRIGGER} bg-white`}>
                <SelectValue placeholder="All Batches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Batches</SelectItem>
                {batches.map((b) => (
                  <SelectItem key={b} value={b}>
                    {b}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={`${FILTER_FIELD} min-w-36`}>
            <Label className={FILTER_LABEL}>Search</Label>
            <div className="relative">
              <Search className={FILTER_SEARCH_ICON} />
              <Input
                placeholder="Search person..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${FILTER_INPUT} bg-white pl-7`}
              />
            </div>
          </div>
        </div>

        {isLoading ? (
          <TableSkeleton rows={6} columns={12} />
        ) : (
          <Card className="border-rose-200/60 overflow-hidden">
            <CardContent className="p-0">
              <DataTable
                columns={columns}
                data={filteredData}
                pageSize={50}
                resetPageKey={`${daysFilter}|${trainerFilter}|${batchFilter}|${search}`}
                emptyMessage="No fee dues found."
                headerClassName="bg-gradient-to-r from-rose-500 to-red-600"
              />
            </CardContent>
          </Card>
        )}
      </div>
    </PageTransition>
  );
}
