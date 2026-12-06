import { useState, useRef, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Download,
  Mail,
  MessageSquare,
  Pencil,
  Search,
  User,
  UserCheck,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { TablePagination } from "@/components/ui/table-pagination";
import { usePagination } from "@/hooks/usePagination";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TableSkeleton } from "@/components/loaders/TableSkeleton";
import { QueryError } from "@/components/errors/QueryError";
import { PageTransition } from "@/components/animations/PageTransition";
import { FilterActions } from "@/components/ui/filter-actions";

import { adminService } from "@/services/admin.service";
import { CANDIDATE_EMAIL_SUBJECT } from "@/constants/email";
import { getErrorMessage } from "@/services/api";
import type {
  CandidateReportRow,
  CourseStatusFilter,
  CvStatusFilter,
  HrPortalFilter,
} from "@/types/admin.types";
import { CV_STATUS_FILTERS } from "@/constants/cv-status";
import { formatDate } from "@/utils/format";
import { ProfileDialog } from "../components/ProfileDialog";
import { HR_PORTAL_FILTERS, hrPortalText } from "@/constants/recruiter-visibility";
import { COURSE_STATUS_FILTERS, courseStatusLabel } from "@/constants/course-status";
import { CourseStatusBadge } from "@/components/ui/course-status-badge";
import {
  ExcludeFromHrPortalDialog,
  HrPortalSelect,
  useHrPortalMutation,
} from "../components/HrPortal";
import { getTechnicalScore, scorePillClass } from "@/utils/technical-score";
import {
  FILTER_BAR,
  FILTER_FIELD,
  FILTER_LABEL,
  FILTER_INPUT,
  FILTER_TRIGGER,
  FILTER_SEARCH_ICON,
} from "@/constants/filter-bar";

const EXP_RANGES = [
  { label: "0-2 Yrs", min: 0, max: 2 },
  { label: "2-4 Yrs", min: 2, max: 4 },
  { label: "4-6 Yrs", min: 4, max: 6 },
  { label: "6-8 Yrs", min: 6, max: 8 },
  { label: "8-10 Yrs", min: 8, max: 10 },
  { label: "10-15 Yrs", min: 10, max: 15 },
  { label: "15+ Yrs", min: 15, max: undefined },
] as const;

/**
 * Excel turns "9/10" or "12/20" into a date (9-Oct, 20-Dec), so scores go
 * into the CSV as "9 out of 10".
 */
const csvScore = (text: string) =>
  text.replace(/(\d+(?:\.\d+)?)\/(\d+)/g, "$1 out of $2");

function exportCandidatesCsv(items: CandidateReportRow[]) {
  const headers = [
    "S.No",
    "Name",
    "Course",
    "Phone",
    "Area",
    "City",
    "Experience",
    "Technical Score",
    "Communication Skill",
    "Course Status",
    "Course End Date",
    "CV",
    "HR Portal",
    "Remarks",
  ];

  const escape = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const rows = items.map((r, i) => {
    return [
      i + 1,
      r.name,
      r.course,
      r.phone ?? "-",
      r.area ?? "-",
      r.city ?? "-",
      `${r.itExperienceYears} yrs`,
      csvScore(getTechnicalScore(r).text),
      `${Number(r.communicationScore)} out of 10`,
      courseStatusLabel(r.completionStatus),
      formatDate(r.courseEndDate) || "-",
      r.cvUrl ? "Present" : "Missing",
      hrPortalText(r),
      r.remarks ?? "",
    ]
      .map(escape)
      .join(",");
  });

  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `candidates_${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function CandidateFilterPage() {
  const queryClient = useQueryClient();
  const [course, setCourse] = useState("");
  const [city, setCity] = useState("");
  const [expRange, setExpRange] = useState("");
  const [minTech, setMinTech] = useState("");
  const [minComm, setMinComm] = useState("");
  const [courseStatus, setCourseStatus] = useState<CourseStatusFilter | "">("");
  const [hrPortal, setHrPortal] = useState<HrPortalFilter | "">("");
  const [cvStatus, setCvStatus] = useState<CvStatusFilter | "">("");
  const [profileStudentId, setProfileStudentId] = useState<string | null>(null);
  // Students the bulk "Exclude from HR portal" dialog is open for
  const [excludeIds, setExcludeIds] = useState<string[] | null>(null);

  const selectedExpRange = EXP_RANGES.find((r) => r.label === expRange);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [emailDialog, setEmailDialog] = useState(false);
  const [emailTargetIds, setEmailTargetIds] = useState<string[]>([]);
  const [commentDialog, setCommentDialog] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [comment, setComment] = useState("");
  const [editingRemarkId, setEditingRemarkId] = useState<string | null>(null);
  const [editingRemarkValue, setEditingRemarkValue] = useState("");
  const remarkInputRef = useRef<HTMLInputElement>(null);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: [
      "admin",
      "reports",
      "candidates",
      { course, city, expRange, minTech, minComm, courseStatus, hrPortal, cvStatus },
    ],
    queryFn: () =>
      adminService.getCandidateReport({
        course: course || undefined,
        city: city || undefined,
        minExperience: selectedExpRange?.min,
        maxExperience: selectedExpRange?.max,
        minTechnicalRating: minTech ? Number(minTech) : undefined,
        minCommunicationRating: minComm ? Number(minComm) : undefined,
        courseStatus: courseStatus || undefined,
        hrPortal: hrPortal || undefined,
        cvStatus: cvStatus || undefined,
      }),
  });

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    if (!searchQuery.trim()) return data.items;
    const q = searchQuery.toLowerCase();
    return data.items.filter(
      (row) =>
        row.name.toLowerCase().includes(q) ||
        row.course.toLowerCase().includes(q) ||
        (row.phone && row.phone.includes(q)) ||
        (row.city && row.city.toLowerCase().includes(q)) ||
        (row.area && row.area.toLowerCase().includes(q)) ||
        (row.remarks && row.remarks.toLowerCase().includes(q)),
    );
  }, [data?.items, searchQuery]);

  // Only one page of rows is mounted, so dialogs, the inline remark editor
  // and typing in the email form don't re-render the whole candidate list.
  const pagination = usePagination(
    filteredItems,
    `${course}|${city}|${expRange}|${minTech}|${minComm}|${courseStatus}|${hrPortal}|${cvStatus}|${searchQuery}`,
  );

  // Bulk "Include in HR portal"; excluding goes through the reason dialog
  const includeMutation = useHrPortalMutation(() => setSelectedIds([]));

  const downloadBulkMutation = useMutation({
    mutationFn: () => adminService.downloadBulkCvs(selectedIds),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "CVs.zip";
      link.click();
      URL.revokeObjectURL(url);
      toast.success("CVs downloaded");
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const sendEmailMutation = useMutation({
    mutationFn: () =>
      adminService.sendBulkEmail(emailTargetIds, emailSubject, emailBody),
    onSuccess: () => {
      toast.success("Email(s) sent");
      setEmailDialog(false);
      setEmailTargetIds([]);
      setEmailSubject("");
      setEmailBody("");
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const openEmailDialog = (ids: string[]) => {
    setEmailTargetIds(ids);
    setEmailSubject(CANDIDATE_EMAIL_SUBJECT);
    setEmailBody("");
    setEmailDialog(true);
  };

  const updateRemarkMutation = useMutation({
    mutationFn: ({ enrollmentId, studentId, remark }: { enrollmentId: string; studentId: string; remark: string }) =>
      adminService.updateCandidateRemark(enrollmentId, studentId, remark),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "reports", "candidates"] });
      toast.success("Remark updated");
      setEditingRemarkId(null);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  useEffect(() => {
    if (editingRemarkId && remarkInputRef.current) {
      remarkInputRef.current.focus();
    }
  }, [editingRemarkId]);

  const addCommentMutation = useMutation({
    mutationFn: () => adminService.addBulkComment(selectedIds, comment),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["admin", "reports", "candidates"],
      });
      toast.success("Comment added");
      setCommentDialog(false);
      setComment("");
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const courses = data?.courses ?? [];
  const cities = data?.cities ?? [];

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const toggleAll = () => {
    if (!filteredItems.length) return;
    if (selectedIds.length === filteredItems.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map((i) => i.id));
    }
  };

  const [downloadingCvId, setDownloadingCvId] = useState<string | null>(null);

  const handleDownloadSingle = async (studentId: string) => {
    try {
      setDownloadingCvId(studentId);
      const blob = await adminService.downloadCv(studentId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "CV.pdf";
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDownloadingCvId(null);
    }
  };

  if (isError) {
    return <QueryError error={error} onRetry={refetch} />;
  }

  return (
    <PageTransition>
      <div className="space-y-4">
        {/* Sticky upper section */}
        <div className="sticky top-0 z-10 space-y-4 bg-background pb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 p-2.5 shadow-md shadow-emerald-200/50">
                <Users className="h-5 w-5 text-white" />
              </div>
              <div>
                <h2 className="flex items-center gap-2 text-2xl font-bold">
                  Candidate Filter Report
                  {!isLoading && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">
                      {filteredItems.length}{" "}
                      {filteredItems.length === 1 ? "candidate" : "candidates"}
                    </span>
                  )}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Search and filter candidates by skills and ratings
                </p>
              </div>
            </div>
            <FilterActions
              onReset={() => {
                setCourse("");
                setCity("");
                setExpRange("");
                setMinTech("");
                setMinComm("");
                setCourseStatus("");
                setHrPortal("");
                setCvStatus("");
                setSearchQuery("");
              }}
              onRefresh={() => refetch()}
              isFetching={isFetching}
              onExport={
                data?.items && data.items.length > 0
                  ? () => exportCandidatesCsv(filteredItems)
                  : undefined
              }
            />
          </div>

          <Card className="border-emerald-200/60 bg-gradient-to-r from-emerald-100 to-green-100 py-3">
            {/* Nine filters on one row at desktop width (smaller minimums, short
                labels); the row still wraps when the window is narrower */}
            <CardContent className="px-4">
              <div className={FILTER_BAR}>
                <div className={`${FILTER_FIELD} min-w-24`}>
                  <Label className={FILTER_LABEL}>Course</Label>
                  <Select value={course} onValueChange={setCourse}>
                    <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {courses.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className={`${FILTER_FIELD} min-w-24`}>
                  <Label className={FILTER_LABEL}>City</Label>
                  <Select value={city} onValueChange={setCity}>
                    <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {cities.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className={`${FILTER_FIELD} min-w-24`}>
                  <Label className={FILTER_LABEL}>Min IT Exp</Label>
                  <Select
                    value={expRange || "ALL"}
                    onValueChange={(v) => setExpRange(v === "ALL" ? "" : v)}
                  >
                    <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {EXP_RANGES.map((r) => (
                        <SelectItem key={r.label} value={r.label}>
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className={`${FILTER_FIELD} min-w-20`}>
                  <Label className={FILTER_LABEL}>Min Tech</Label>
                  <Input
                    type="number"
                    value={minTech}
                    onChange={(e) => setMinTech(e.target.value)}
                    className={FILTER_INPUT}
                    placeholder="1-10"
                    min="1"
                    max="10"
                  />
                </div>
                <div className={`${FILTER_FIELD} min-w-20`}>
                  <Label className={FILTER_LABEL}>Min Comm</Label>
                  <Input
                    type="number"
                    value={minComm}
                    onChange={(e) => setMinComm(e.target.value)}
                    className={FILTER_INPUT}
                    placeholder="1-10"
                    min="1"
                    max="10"
                  />
                </div>
                <div className={`${FILTER_FIELD} min-w-24`}>
                  <Label className={FILTER_LABEL}>Course Status</Label>
                  <Select
                    value={courseStatus || "ALL"}
                    onValueChange={(v) =>
                      setCourseStatus(v === "ALL" ? "" : (v as CourseStatusFilter))
                    }
                  >
                    <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {COURSE_STATUS_FILTERS.map((f) => (
                        <SelectItem key={f.value} value={f.value}>
                          {f.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className={`${FILTER_FIELD} min-w-24`}>
                  <Label className={FILTER_LABEL}>HR Portal</Label>
                  <Select
                    value={hrPortal || "ALL"}
                    onValueChange={(v) =>
                      setHrPortal(v === "ALL" ? "" : (v as HrPortalFilter))
                    }
                  >
                    <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {HR_PORTAL_FILTERS.map((f) => (
                        <SelectItem key={f.value} value={f.value}>
                          {f.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className={`${FILTER_FIELD} min-w-24`}>
                  <Label className={FILTER_LABEL}>CV Status</Label>
                  <Select
                    value={cvStatus || "ALL"}
                    onValueChange={(v) =>
                      setCvStatus(v === "ALL" ? "" : (v as CvStatusFilter))
                    }
                  >
                    <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {CV_STATUS_FILTERS.map((f) => (
                        <SelectItem key={f.value} value={f.value}>
                          {f.label}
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
                      placeholder="Search across columns..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className={`${FILTER_INPUT} pl-7`}
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
              <span className="text-sm font-semibold text-emerald-800">
                {selectedIds.length} selected
              </span>
              <Button
                size="sm"
                className="bg-emerald-600 text-white hover:bg-emerald-700"
                onClick={() => downloadBulkMutation.mutate()}
                loading={downloadBulkMutation.isPending}
              >
                {!downloadBulkMutation.isPending && (
                  <Download className="mr-1 h-3.5 w-3.5" />
                )}
                {downloadBulkMutation.isPending
                  ? "Downloading..."
                  : "Download CVs"}
              </Button>
              <Button
                size="sm"
                className="bg-blue-600 text-white hover:bg-blue-700"
                onClick={() => openEmailDialog(selectedIds)}
              >
                <Mail className="mr-1 h-3.5 w-3.5" /> Send Email
              </Button>
              <Button
                size="sm"
                className="bg-amber-500 text-white hover:bg-amber-600"
                onClick={() => setCommentDialog(true)}
              >
                <MessageSquare className="mr-1 h-3.5 w-3.5" /> Add Comment
              </Button>
              <Button
                size="sm"
                className="bg-red-600 text-white hover:bg-red-700"
                onClick={() => setExcludeIds(selectedIds)}
              >
                <UserMinus className="mr-1 h-3.5 w-3.5" /> Exclude from HR Portal
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  includeMutation.mutate({ studentIds: selectedIds, reason: null })
                }
                loading={includeMutation.isPending}
              >
                <UserCheck className="mr-1 h-3.5 w-3.5" /> Include in HR Portal
              </Button>
            </div>
          )}
        </div>

        {isLoading ? (
          <TableSkeleton rows={6} columns={14} />
        ) : (
          <>
          <Card className="border-emerald-200/60 overflow-hidden">
            <CardContent className="p-0">
              {/* Tighter cell padding so all columns fit without sideways scroll */}
              <Table className="text-xs [&_td]:px-1.5 [&_th]:px-1.5">
                <TableHeader>
                  <TableRow className="bg-gradient-to-r from-emerald-500 to-green-600 border-0 hover:bg-transparent">
                    <TableHead className="w-8 text-white">
                      <Checkbox
                        checked={
                          selectedIds.length === filteredItems.length &&
                          selectedIds.length > 0
                        }
                        onCheckedChange={toggleAll}
                      />
                    </TableHead>
                    {/* Short titles keep the table inside the screen */}
                    {[
                      { key: "sno", title: "S.", label: "Serial number", narrow: true },
                      { key: "name", title: "Name" },
                      { key: "course", title: "Course" },
                      { key: "location", title: "Location" },
                      { key: "exp", title: "Exp", narrow: true },
                      { key: "tech", title: "Tech. Score", label: "Technical score", narrow: true },
                      { key: "comm", title: "Comm. Skill", label: "Communication skill", narrow: true },
                      { key: "status", title: "Course Status", narrow: true },
                      { key: "end", title: "Course End Date", narrow: true },
                      { key: "hr", title: "HR Portal", narrow: true },
                      { key: "remarks", title: "Remarks" },
                      {
                        key: "profile",
                        title: <User className="h-3.5 w-3.5" aria-hidden />,
                        label: "Profile",
                        narrow: true,
                      },
                      { key: "actions", title: "Actions", narrow: true },
                    ].map((h) => (
                      <TableHead
                        key={h.key}
                        title={h.label}
                        aria-label={h.label}
                        // w-px = as narrow as the content; the spare width goes to Remarks
                        className={`whitespace-normal py-1.5 text-[11px] font-semibold uppercase leading-tight tracking-wide text-white ${
                          "narrow" in h && h.narrow ? "w-px" : ""
                        } ${h.key === "remarks" ? "min-w-[160px]" : ""} ${
                          // Fixed width; long names wrap onto the next line
                          h.key === "name" ? "w-[120px] min-w-[120px] max-w-[120px]" : ""
                        }`}
                      >
                        {h.title}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagination.pageItems.length > 0 ? (
                    pagination.pageItems.map((row, index) => (
                      <TableRow key={row.enrollmentId}>
                        <TableCell>
                          <Checkbox
                            checked={selectedIds.includes(row.id)}
                            onCheckedChange={() => toggleSelect(row.id)}
                          />
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {pagination.pageStart + index + 1}
                        </TableCell>
                        <TableCell className="w-[120px] min-w-[120px] max-w-[120px] whitespace-normal break-words">
                          <div className="font-medium">{row.name}</div>
                          {row.phone && (
                            <div className="text-[11px] text-muted-foreground">{row.phone}</div>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[100px] whitespace-normal">{row.course}</TableCell>
                        <TableCell className="max-w-[100px] whitespace-normal">
                          {[row.area, row.city].filter(Boolean).join(", ") || "-"}
                        </TableCell>
                        <TableCell>{row.itExperienceYears} yrs</TableCell>
                        <TableCell>
                          {(() => {
                            const tech = getTechnicalScore(row);
                            return (
                              <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${scorePillClass(tech.pct)}`}>
                                {tech.text}
                              </span>
                            );
                          })()}
                        </TableCell>
                        <TableCell>
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${scorePillClass(Number(row.communicationScore) * 10)}`}>
                            {Number(row.communicationScore)}/10
                          </span>
                        </TableCell>
                        <TableCell>
                          <CourseStatusBadge status={row.completionStatus} />
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {row.courseEndDate ? formatDate(row.courseEndDate) : "-"}
                        </TableCell>
                        <TableCell>
                          <HrPortalSelect row={row} studentId={row.id} />
                        </TableCell>
                        <TableCell className="min-w-[160px] whitespace-normal">
                          {editingRemarkId === row.enrollmentId ? (
                            <div className="flex items-center gap-1">
                              <Input
                                ref={remarkInputRef}
                                value={editingRemarkValue}
                                onChange={(e) => setEditingRemarkValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    updateRemarkMutation.mutate({
                                      enrollmentId: row.enrollmentId,
                                      studentId: row.id,
                                      remark: editingRemarkValue,
                                    });
                                  } else if (e.key === "Escape") {
                                    setEditingRemarkId(null);
                                  }
                                }}
                                className="h-7 text-xs"
                                disabled={updateRemarkMutation.isPending}
                              />
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0"
                                onClick={() =>
                                  updateRemarkMutation.mutate({
                                    enrollmentId: row.enrollmentId,
                                    studentId: row.id,
                                    remark: editingRemarkValue,
                                  })
                                }
                                disabled={updateRemarkMutation.isPending}
                              >
                                <Check className="h-3.5 w-3.5 text-green-600" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0"
                                onClick={() => setEditingRemarkId(null)}
                                disabled={updateRemarkMutation.isPending}
                              >
                                <X className="h-3.5 w-3.5 text-red-500" />
                              </Button>
                            </div>
                          ) : (
                            <div
                              className="group flex cursor-pointer items-start gap-1 text-xs"
                              onClick={() => {
                                setEditingRemarkId(row.enrollmentId);
                                setEditingRemarkValue(row.remarks ?? "");
                              }}
                              title="Click to edit"
                            >
                              <span className="whitespace-pre-wrap break-words">{row.remarks || "-"}</span>
                              <Pencil className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-primary"
                            title="View Profile"
                            aria-label={`View profile of ${row.name}`}
                            onClick={() => setProfileStudentId(row.id)}
                          >
                            <User className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            {row.cvUrl && (
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-7 w-7 border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                title="Download CV"
                                aria-label={`Download CV of ${row.name}`}
                                onClick={() => handleDownloadSingle(row.id)}
                                loading={downloadingCvId === row.id}
                              >
                                {downloadingCvId !== row.id && <Download className="h-3.5 w-3.5" />}
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-7 w-7 border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                              title="Send Email"
                              aria-label={`Send email to ${row.name}`}
                              onClick={() => openEmailDialog([row.id])}
                            >
                              <Mail className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={14}
                        className="py-8 text-center text-muted-foreground"
                      >
                        No candidates found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <TablePagination {...pagination} />
          </>
        )}

        {/* Email Dialog */}
        <Dialog open={emailDialog} onOpenChange={setEmailDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                Send Email{emailTargetIds.length > 1 ? ` to ${emailTargetIds.length} candidates` : ""}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Subject</Label>
                <Input
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Body</Label>
                <Textarea
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  rows={4}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setEmailDialog(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => sendEmailMutation.mutate()}
                  loading={sendEmailMutation.isPending}
                >
                  {sendEmailMutation.isPending ? "Sending..." : "Send"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        <ExcludeFromHrPortalDialog
          studentIds={excludeIds}
          onClose={() => setExcludeIds(null)}
          onExcluded={() => setSelectedIds([])}
        />

        <ProfileDialog
          studentId={profileStudentId ?? ""}
          open={!!profileStudentId}
          onOpenChange={(open) => {
            if (!open) setProfileStudentId(null);
          }}
        />

        {/* Comment Dialog */}
        <Dialog open={commentDialog} onOpenChange={setCommentDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Comment to Selected</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                placeholder="Enter comment..."
              />
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => setCommentDialog(false)}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => addCommentMutation.mutate()}
                  loading={addCommentMutation.isPending}
                >
                  {addCommentMutation.isPending ? "Adding..." : "Add"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </PageTransition>
  );
}
