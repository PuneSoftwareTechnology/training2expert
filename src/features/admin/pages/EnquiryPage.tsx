import { useState, useMemo, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ClipboardList,
  Mail,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";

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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { TruncatedText } from "@/components/ui/truncated-text";
import { HtmlCodeEditor } from "@/components/ui/html-code-editor";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DataTable, SortableHeader } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/loaders/TableSkeleton";
import { QueryError } from "@/components/errors/QueryError";
import { PageTransition } from "@/components/animations/PageTransition";
import { FilterActions } from "@/components/ui/filter-actions";

import type { EnquiryFormValues } from "../schemas/enquiry.schema";
import {
  EnquiryFormDialog,
  type AssigneeOption,
} from "../components/EnquiryFormDialog";
import { adminService } from "@/services/admin.service";
import { getErrorMessage } from "@/services/api";
import { formatDate, formatShortDate } from "@/utils/format";
import {
  INSTITUTES,
  LEAD_STATUSES,
  DEMO_STATUSES,
  ENQUIRY_TYPES,
} from "@/constants/courses";
import { ASSIGNEES_QUERY_KEY, UNASSIGNED_FILTER } from "@/constants/assignees";
import {
  FILTER_BAR,
  FILTER_FIELD,
  FILTER_LABEL,
  FILTER_INPUT,
  FILTER_TRIGGER,
  FILTER_SEARCH_ICON,
} from "@/constants/filter-bar";
import type {
  LeadStatus,
  DemoStatus,
  Institute,
  EnquiryType,
} from "@/types/common.types";
import type { Enquiry } from "@/types/admin.types";

const LEAD_BADGE: Record<
  LeadStatus,
  "default" | "destructive" | "success" | "warning"
> = {
  NEW: "warning",
  PROSPECTIVE: "default",
  NON_PROSPECTIVE: "destructive",
  ENROLLED: "success",
};

/** Table-only short labels for statuses too long for the Lead column. */
const LEAD_SHORT_LABEL: Partial<Record<LeadStatus, string>> = {
  PROSPECTIVE: "Prosp.",
  NON_PROSPECTIVE: "Non Pros.",
};

const DEMO_BADGE: Record<DemoStatus, "success" | "warning"> = {
  DONE: "success",
  PENDING: "warning",
};

const INSTITUTE_BADGE: Record<string, "default" | "secondary"> = {
  TECHVAA: "default",
  TCH: "secondary",
};

/** Table-only display names; TCH is an acronym so it stays as is. */
const INSTITUTE_TABLE_LABEL: Record<string, string> = {
  TECHVAA: "Techvaa",
};

const ENQUIRY_TYPE_BADGE:Record<string, "default" | "secondary" | "outline"> =
  {
    WALKIN: "default",
    PHONE: "secondary",
    WEBSITE: "outline",
  };

const FILTER_SELECTS = [
  { label: "Lead Status", key: "lead" as const, options: LEAD_STATUSES },
  { label: "Demo Status", key: "demo" as const, options: DEMO_STATUSES },
  {
    label: "Institute",
    key: "institute" as const,
    options: INSTITUTES.map((i) => ({ value: i, label: i })),
  },
  {
    label: "Enquiry Type",
    key: "enquiryType" as const,
    options: ENQUIRY_TYPES.map((t) => ({ ...t })),
  },
  {
    label: "Starred",
    key: "starred" as const,
    options: [
      { value: "true", label: "Starred" },
      { value: "false", label: "Not starred" },
    ],
  },
];

const DEMO_EMAIL_SUBJECT =
  "Thank You for Attending the Demo Session – Take the Next Step in Your Career";

const DEMO_EMAIL_BODY = `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#333;">Dear Candidate,</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#333;">Thank you for attending our demo session. We hope you found the session informative &amp; practical.</p>
<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#333;">At <strong>Tech Concept Hub</strong>, our focus is not only on teaching concepts but also on helping students gain real industry-oriented practical knowledge, confidence, and job-ready skills.</p>
<div style="background:#f6f3fc;border-left:4px solid #4a1a8a;padding:18px 22px;margin:20px 0;border-radius:0 6px 6px 0;">
  <p style="margin:0 0 12px;font-weight:600;color:#4a1a8a;font-size:15px;">✅ What you will get in the complete course</p>
  <ul style="padding-left:20px;margin:0;color:#333;line-height:1.8;font-size:14px;">
    <li>Practical hands-on training</li>
    <li>Real-time business scenario explanation</li>
    <li>Guidance from experienced industry trainers</li>
    <li>Interview preparation support</li>
    <li>Resume/CV building assistance</li>
    <li>Recorded sessions &amp; practice materials</li>
    <li>Support for projects and assignments</li>
    <li>Certification guidance</li>
    <li>Placement Assistance</li>
  </ul>
</div>
<p style="margin:20px 0 16px;font-size:15px;line-height:1.6;color:#333;">If you would like to enroll or need complete course details such as syllabus, fees, batch timings, or career guidance, simply contact us.</p>
<p style="margin:28px 0 0;font-size:15px;line-height:1.6;color:#333;">Best Regards,<br><strong>Tech Concept Hub Team</strong><br>📞 Contact: <a href="tel:7262000918" style="color:#4a1a8a;text-decoration:none;font-weight:600;">7262000918</a></p>`;

// Wrap text into lines of at most `limit` chars, breaking on word
// boundaries (falls back to a hard break for words longer than the limit).
// Existing line breaks are preserved so each follow-up stays on its own line.
function wrapText(text: string, limit = 100): string {
  return text
    .split(/\r?\n/)
    .map((paragraph) => wrapLine(paragraph, limit))
    .join("\n");
}

function wrapLine(text: string, limit: number): string {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/[^\S\n]+/).filter(Boolean)) {
    if (!line) {
      line = word;
    } else if (line.length + 1 + word.length <= limit) {
      line += ` ${word}`;
    } else {
      lines.push(line);
      line = word;
    }
    while (line.length > limit) {
      lines.push(line.slice(0, limit));
      line = line.slice(limit);
    }
  }
  if (line) lines.push(line);
  return lines.join("\n");
}

/**
 * Read-only Assigned To: first name only to keep the column narrow, full name
 * in a tooltip. It is changed from the Add / Edit enquiry dialog.
 */
function AssigneeName({ name }: { name: string | null | undefined }) {
  const fullName = name?.trim();
  if (!fullName) return <span className="text-muted-foreground">-</span>;
  const firstName = fullName.split(/\s+/)[0];
  if (firstName === fullName) return <span>{fullName}</span>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span>{firstName}</span>
      </TooltipTrigger>
      <TooltipContent>{fullName}</TooltipContent>
    </Tooltip>
  );
}

/** Email as an icon: hover shows the address, click copies it. */
function EmailIcon({ email }: { email: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard
              .writeText(email)
              .then(() => toast.success("Email copied"))
              .catch(() => toast.error("Could not copy email"))
          }
          aria-label={`Copy email ${email}`}
          className="mx-auto flex h-6 w-6 items-center justify-center rounded-md text-sky-600 hover:bg-sky-50"
        >
          <Mail className="h-4 w-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent>
        {email}
        <span className="block opacity-70">Click to copy</span>
      </TooltipContent>
    </Tooltip>
  );
}

function exportEnquiriesCsv(items: Enquiry[]) {
  const headers = [
    "Assigned To",
    "Date",
    "Name",
    "Phone",
    "Email",
    "Course",
    "Institute",
    "Enquiry Type",
    "Lead Status",
    "Demo Status",
    "Demo Date",
    "Comment",
  ];

  const escape = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const rows = items.map((e) => {
    const raw = e as unknown as Record<string, string>;
    return [
      e.assigned_to_name ?? "",
      e.enquiry_date ? formatDate(e.enquiry_date) : "",
      e.name,
      e.phone,
      e.email ?? "",
      e.course ?? "",
      e.institute,
      ENQUIRY_TYPES.find((t) => t.value === e.enquiry_type)?.label ??
        e.enquiry_type ??
        "",
      LEAD_STATUSES.find((s) => s.value === (raw.lead_status ?? e.leadStatus))
        ?.label ??
        raw.lead_status ??
        e.leadStatus,
      DEMO_STATUSES.find((s) => s.value === (raw.demo_status ?? e.demoStatus))
        ?.label ??
        raw.demo_status ??
        e.demoStatus,
      e.demo_date ? formatDate(e.demo_date) : "",
      e.comment ?? "",
    ]
      .map(escape)
      .join(",");
  });

  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `enquiries_${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function EnquiryPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEnquiry, setEditingEnquiry] = useState<Enquiry | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    fromDate: searchParams.get("fromDate") ?? "",
    toDate: searchParams.get("toDate") ?? "",
    lead: searchParams.get("leadStatus") ?? "",
    demo: searchParams.get("demoStatus") ?? "",
    institute: searchParams.get("institute") ?? "",
    course: searchParams.get("course") ?? "",
    enquiryType: searchParams.get("enquiryType") ?? "",
    starred: searchParams.get("starred") ?? "",
    assignedTo: searchParams.get("assignedTo") ?? "",
  }));

  useEffect(() => {
    if (Array.from(searchParams.keys()).length > 0) {
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [searchText, setSearchText] = useState("");
  const [emailDialog, setEmailDialog] = useState(false);
  const [emailTargetIds, setEmailTargetIds] = useState<string[]>([]);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["admin", "enquiries", filters],
    queryFn: () =>
      adminService.getEnquiries({
        fromDate: filters.fromDate || undefined,
        toDate: filters.toDate || undefined,
        leadStatus: (filters.lead as LeadStatus) || undefined,
        demoStatus: (filters.demo as DemoStatus) || undefined,
        institute: (filters.institute as Institute) || undefined,
        course: filters.course || undefined,
        enquiryType: (filters.enquiryType as EnquiryType) || undefined,
        starred: (filters.starred as "true" | "false") || undefined,
        assignedTo: filters.assignedTo || undefined,
      }),
  });

  const { data: assignees } = useQuery({
    queryKey: ASSIGNEES_QUERY_KEY,
    queryFn: adminService.getAssignees,
  });

  const assigneeOptions = useMemo<AssigneeOption[]>(
    () => (assignees ?? []).map((a) => ({ value: a.user_id, label: a.name })),
    [assignees],
  );

  const { data: masterCourses, isLoading: coursesLoading } = useQuery({
    queryKey: ["admin", "master-courses", "ENQUIRY"],
    queryFn: () => adminService.getMasterCourses(true, "ENQUIRY"),
  });

  const courseOptions = useMemo(
    () => (masterCourses ?? []).map((c) => c.name),
    [masterCourses],
  );

  // Filter options: master list + legacy course names on existing records.
  // Blanks are dropped — Radix throws on a SelectItem with an empty value.
  const courses = useMemo(() => {
    const names = [...courseOptions, ...(data?.courses ?? [])]
      .map((c) => (c ?? "").trim())
      .filter(Boolean);
    return [...new Set(names)].sort();
  }, [courseOptions, data?.courses]);

  const invalidateAndClose = () => {
    queryClient.invalidateQueries({ queryKey: ["admin", "enquiries"] });
    // Assigned To is saved with the form, so these can change too.
    queryClient.invalidateQueries({
      queryKey: ["admin", "reports", "enquiry-figures"],
    });
    queryClient.invalidateQueries({ queryKey: ["super-admin", "assignees"] });
    refetch();
    // editingEnquiry is left as-is so the dialog title doesn't flip to
    // "Add Enquiry" during the close animation; openEdit/openCreate set it.
    setDialogOpen(false);
  };

  // Assigned To has its own endpoint, so create/update save it as a second call.
  const createMutation = useMutation({
    mutationFn: async ({
      data,
      assignedTo,
    }: {
      data: EnquiryFormValues;
      assignedTo: string | null;
    }) => {
      const row = await adminService.createEnquiry(
        data as Omit<Enquiry, "id">,
      );
      if (assignedTo) await adminService.setEnquiryAssignee(row.id, assignedTo);
      return row;
    },
    onSuccess: () => {
      invalidateAndClose();
      toast.success("Enquiry created");
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      data,
      assignedTo,
    }: {
      id: string;
      data: Partial<EnquiryFormValues>;
      /** undefined = unchanged */
      assignedTo?: string | null;
    }) => {
      const row = await adminService.updateEnquiry(
        id,
        data as Partial<Enquiry>,
      );
      if (assignedTo !== undefined) {
        await adminService.setEnquiryAssignee(id, assignedTo);
      }
      return row;
    },
    onSuccess: () => {
      invalidateAndClose();
      toast.success("Enquiry updated");
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: adminService.deleteEnquiry,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "enquiries"] });
      toast.success("Enquiry deleted");
      setDeleteId(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  // Star flips instantly in the table; the server call follows. On failure the
  // list is refetched so the row snaps back to its real state.
  const enquiriesKey = ["admin", "enquiries", filters];
  const starMutation = useMutation({
    mutationFn: ({ id, starred }: { id: string; starred: boolean }) =>
      adminService.setEnquiryStarred(id, starred),
    onMutate: ({ id, starred }) => {
      queryClient.setQueryData<typeof data>(enquiriesKey, (old) =>
        old
          ? {
              ...old,
              items: old.items.map((e) =>
                e.id === id ? { ...e, is_starred: starred } : e,
              ),
            }
          : old,
      );
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
      queryClient.invalidateQueries({ queryKey: ["admin", "enquiries"] });
    },
    onSuccess: () => {
      // A starred filter means the row may no longer belong in this list.
      if (filters.starred) {
        queryClient.invalidateQueries({ queryKey: ["admin", "enquiries"] });
      }
      queryClient.invalidateQueries({
        queryKey: ["admin", "reports", "enquiry-figures"],
      });
    },
  });

  const sendEmailMutation = useMutation({
    mutationFn: () =>
      adminService.sendEnquiryBulkEmail(
        emailTargetIds,
        emailSubject,
        emailBody,
      ),
    onSuccess: (res) => {
      const skippedMsg = res.skipped
        ? ` (${res.skipped} skipped — no email)`
        : "";
      toast.success(`${res.sent} email(s) sent${skippedMsg}`);
      setEmailDialog(false);
      setEmailTargetIds([]);
      setEmailSubject("");
      setEmailBody("");
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  // Handlers below are memoized so the table's `columns` stay stable and the
  // table doesn't re-render when unrelated page state (e.g. a dialog) changes.
  const openEmailDialog = useCallback((ids: string[]) => {
    setEmailTargetIds(ids);
    setEmailSubject(DEMO_EMAIL_SUBJECT);
    setEmailBody(DEMO_EMAIL_BODY);
    setEmailDialog(true);
  }, []);

  const onSubmit = (values: EnquiryFormValues) => {
    const { enquiry_date, demo_date, comment, assignedTo, ...rest } = values;
    const assignee = assignedTo || null;
    const payload = {
      ...rest,
      enquiryDate: enquiry_date,
      demoDate: demo_date || undefined,
      comment: comment || undefined,
    };
    editingEnquiry
      ? updateMutation.mutate({
          id: editingEnquiry.id,
          data: payload as unknown as Partial<EnquiryFormValues>,
          assignedTo:
            assignee === (editingEnquiry.assigned_to ?? null)
              ? undefined
              : assignee,
        })
      : createMutation.mutate({
          data: payload as unknown as EnquiryFormValues,
          assignedTo: assignee,
        });
  };

  const openEdit = useCallback((enquiry: Enquiry) => {
    setEditingEnquiry(enquiry);
    setDialogOpen(true);
  }, []);

  const openCreate = () => {
    setEditingEnquiry(null);
    setDialogOpen(true);
  };

  const toggleStar = starMutation.mutate;

  const filteredData = useMemo(() => {
    const items = data?.items ?? [];
    if (!searchText.trim()) return items;
    const term = searchText.toLowerCase();
    return items.filter((e) =>
      [
        e.name,
        e.phone,
        e.email,
        e.course,
        e.institute,
        ENQUIRY_TYPES.find((t) => t.value === e.enquiry_type)?.label,
        e.comment,
        e.assigned_to_name,
      ]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(term)),
    );
  }, [data?.items, searchText]);

  const columns = useMemo<ColumnDef<Enquiry>[]>(() => [
    {
      id: "sno",
      header: "n.",
      cell: ({ row }) => (
        <span className="font-medium">{row.index + 1}</span>
      ),
      enableSorting: false,
      // w-px shrinks the column to its content instead of sharing spare width.
      meta: { className: "w-px px-1 text-center" },
    },
    {
      id: "star",
      header: () => (
        <Star
          className="mx-auto h-4 w-4 text-muted-foreground"
          aria-label="Starred"
        />
      ),
      cell: ({ row }) => {
        const e = row.original;
        const starred = !!e.is_starred;
        return (
          <button
            type="button"
            onClick={() => toggleStar({ id: e.id, starred: !starred })}
            title={starred ? "Unstar" : "Star"}
            aria-label={starred ? "Unstar enquiry" : "Star enquiry"}
            aria-pressed={starred}
            className="mx-auto flex h-6 w-6 items-center justify-center rounded-md hover:bg-amber-50"
          >
            <Star
              className={`h-4 w-4 ${
                starred
                  ? "fill-amber-400 text-amber-500"
                  : "text-muted-foreground/50 hover:text-amber-500"
              }`}
            />
          </button>
        );
      },
      enableSorting: false,
      meta: { className: "w-px px-0.5" },
    },
    {
      id: "assigned_to",
      header: "Assigned To",
      enableSorting: false,
      // Read-only here; Assigned To is changed from the Edit dialog.
      cell: ({ row }) => <AssigneeName name={row.original.assigned_to_name} />,
      meta: { className: "w-px px-1.5" },
    },
    {
      accessorKey: "enquiry_date",
      header: ({ column }) => (
        <SortableHeader
          column={column}
          title="Date"
          className="ml-0 gap-1 px-0.5 has-[>svg]:px-0.5"
        />
      ),
      cell: ({ getValue }) => {
        const v = getValue<string>();
        return (
          <span className="whitespace-nowrap">
            {v ? formatShortDate(v) : "-"}
          </span>
        );
      },
      meta: { className: "w-px px-1.5" },
    },
    {
      accessorKey: "name",
      header: ({ column }) => (
        <SortableHeader
          column={column}
          title="Name"
          className="ml-0 gap-1 px-0.5 has-[>svg]:px-0.5"
        />
      ),
      // Fixed at ~12 characters; the full name is in the tooltip.
      cell: ({ getValue }) => (
        <TruncatedText
          text={getValue<string>()}
          maxWidth="12ch"
          className="font-medium"
        />
      ),
      meta: { className: "w-px px-1.5" },
    },
    // Always 10 digits, so the column only needs to fit that.
    {
      accessorKey: "phone",
      header: "Phone",
      meta: { className: "w-px px-1.5 tabular-nums" },
    },
    // Email is an icon and Course is truncated, both with the full value in a
    // tooltip, so more columns fit on screen.
    {
      accessorKey: "email",
      // Icon header (like the star column) so "EMAIL" doesn't set the width.
      header: () => (
        <Mail className="mx-auto h-4 w-4" aria-label="Email" />
      ),
      enableSorting: false,
      cell: ({ getValue }) => {
        const v = getValue<string>();
        return v ? (
          <EmailIcon email={v} />
        ) : (
          <span className="block text-center">-</span>
        );
      },
      meta: { className: "w-px px-0.5" },
    },
    {
      accessorKey: "course",
      header: "Course",
      cell: ({ getValue }) => {
        const v = getValue<string>();
        // Fixed at ~12 characters; the full name is in the tooltip.
        return v ? <TruncatedText text={v} maxWidth="12ch" /> : "-";
      },
      meta: { className: "w-px px-1.5" },
    },
    {
      accessorKey: "institute",
      header: "Ins.",
      cell: ({ getValue }) => {
        const v = getValue<string>() ?? "-";
        return (
          <Badge variant={INSTITUTE_BADGE[v] ?? "outline"} className="px-1.5">
            {INSTITUTE_TABLE_LABEL[v] ?? v}
          </Badge>
        );
      },
      meta: { className: "w-px px-1.5" },
    },
    {
      accessorKey: "enquiry_type",
      // Short header like "Ins." / "Lead" / "Demo", so the column is only as
      // wide as its badges.
      header: "Type",
      cell: ({ getValue }) => {
        const v = getValue<string>();
        if (!v) return "-";
        const label = ENQUIRY_TYPES.find((t) => t.value === v)?.label ?? v;
        return (
          <Badge
            variant={ENQUIRY_TYPE_BADGE[v] ?? "outline"}
            className="px-1.5"
          >
            {label}
          </Badge>
        );
      },
      meta: { className: "w-px px-1.5" },
    },
    {
      accessorKey: "lead_status",
      header: "Lead",
      cell: ({ getValue }) => {
        const v = getValue<LeadStatus>();
        const label = LEAD_STATUSES.find((s) => s.value === v)?.label ?? v;
        // Shortened in the table only (filters, form and CSV keep the full
        // label) so the column stays narrow; the full label is on hover.
        const short = LEAD_SHORT_LABEL[v] ?? label;
        return (
          <Badge
            variant={LEAD_BADGE[v]}
            className="px-1.5"
            title={short !== label ? label : undefined}
          >
            {short}
          </Badge>
        );
      },
      meta: { className: "w-px px-1.5" },
    },
    {
      accessorKey: "demo_status",
      header: "Demo",
      cell: ({ getValue }) => {
        const v = getValue<DemoStatus>();
        const label = DEMO_STATUSES.find((s) => s.value === v)?.label ?? v;
        return (
          <Badge variant={DEMO_BADGE[v]} className="px-1.5">
            {label}
          </Badge>
        );
      },
      meta: { className: "w-px px-1.5" },
    },
    {
      accessorKey: "demo_date",
      header: ({ column }) => (
        <SortableHeader column={column} title="Demo Date" />
      ),
      cell: ({ getValue }) => {
        const v = getValue<string>();
        return (
          <span className="whitespace-nowrap">
            {v ? formatShortDate(v) : "-"}
          </span>
        );
      },
    },
    {
      accessorKey: "comment",
      header: "Comment",
      cell: ({ getValue }) => {
        const v = getValue<string>();
        return v ? (
          <span
            className="block min-w-[420px] max-w-[420px] whitespace-pre-wrap break-words"
            title={v}
          >
            {wrapText(v, 200)}
          </span>
        ) : (
          "-"
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      cell: ({ row }) => {
        const e = row.original;
        return (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
              onClick={() => openEdit(e)}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            {e.email && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
                onClick={() => openEmailDialog([e.id])}
                title="Send email"
              >
                <Mail className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-red-500 hover:bg-red-50 hover:text-red-600"
              onClick={() => setDeleteId(e.id)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        );
      },
    },
  ], [
    toggleStar,
    openEdit,
    openEmailDialog,
  ]);

  const isSaving = createMutation.isPending || updateMutation.isPending;

  if (isError) return <QueryError error={error} onRetry={refetch} />;

  return (
    <PageTransition>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 p-2.5 shadow-md shadow-amber-200/50">
              <ClipboardList className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">Enquiry Management</h2>
              <p className="text-sm text-muted-foreground">
                Track and manage all student enquiries ·{" "}
                <span className="font-semibold text-foreground">
                  {filteredData.length} students
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <FilterActions
              onReset={() => {
                setFilters({
                  fromDate: "",
                  toDate: "",
                  lead: "",
                  demo: "",
                  institute: "",
                  course: "",
                  enquiryType: "",
                  starred: "",
                  assignedTo: "",
                });
                setSearchText("");
                queryClient.invalidateQueries({
                  queryKey: ["admin", "enquiries"],
                });
              }}
              onRefresh={() => refetch()}
              isFetching={isFetching}
              onExport={
                filteredData.length
                  ? () => exportEnquiriesCsv(filteredData)
                  : undefined
              }
            />
            <Button
              onClick={openCreate}
              className="bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md shadow-amber-200/50 hover:from-amber-600 hover:to-orange-700"
            >
              <Plus className="mr-2" /> Add Enquiry
            </Button>
          </div>
        </div>

        {/* Filters: one row on a normal laptop screen. Each field stretches to
            share the width (flex-1) down to a minimum, then the row wraps. */}
        <Card className="border-amber-200/60 bg-gradient-to-r from-amber-100 to-orange-200 py-3">
          <CardContent className="px-4">
            <div className={FILTER_BAR}>
              {(["fromDate", "toDate"] as const).map((key) => (
                <div key={key} className={`${FILTER_FIELD} min-w-32`}>
                  <Label className={FILTER_LABEL}>
                    {key === "fromDate" ? "From Date" : "To Date"}
                  </Label>
                  <Input
                    type="date"
                    value={filters[key]}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, [key]: e.target.value }))
                    }
                    className={FILTER_INPUT}
                  />
                </div>
              ))}
              <div className={`${FILTER_FIELD} min-w-32`}>
                <Label className={FILTER_LABEL}>Search</Label>
                <div className="relative">
                  <Search className={FILTER_SEARCH_ICON} />
                  <Input
                    placeholder="Search..."
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    className={`${FILTER_INPUT} pl-7`}
                  />
                </div>
              </div>
              {FILTER_SELECTS.map(({ label, key, options }) => (
                <div key={key} className={`${FILTER_FIELD} min-w-24`}>
                  <Label className={FILTER_LABEL}>{label}</Label>
                  <Select
                    value={filters[key] || "ALL"}
                    onValueChange={(v) =>
                      setFilters((f) => ({ ...f, [key]: v === "ALL" ? "" : v }))
                    }
                  >
                    <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {options.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
              <div className={`${FILTER_FIELD} min-w-28`}>
                <Label className={FILTER_LABEL}>Course</Label>
                <Select
                  value={filters.course || "ALL"}
                  onValueChange={(v) =>
                    setFilters((f) => ({
                      ...f,
                      course: v === "ALL" ? "" : v,
                    }))
                  }
                >
                  <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                    <SelectValue placeholder="All Courses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Courses</SelectItem>
                    {courses.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className={`${FILTER_FIELD} min-w-24`}>
                <Label className={FILTER_LABEL}>Assigned To</Label>
                <Select
                  value={filters.assignedTo || "ALL"}
                  onValueChange={(v) =>
                    setFilters((f) => ({
                      ...f,
                      assignedTo: v === "ALL" ? "" : v,
                    }))
                  }
                >
                  <SelectTrigger size="sm" className={FILTER_TRIGGER}>
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All</SelectItem>
                    <SelectItem value={UNASSIGNED_FILTER}>Unassigned</SelectItem>
                    {assigneeOptions.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        {isLoading ? (
          <TableSkeleton rows={8} columns={9} />
        ) : (
          <Card className="gap-0 overflow-hidden border-amber-200/60 py-0">
            {/* The filter bar and pagination are compact here, so the table
                can be taller than the shared 100vh-280px cap. */}
            <CardContent className="p-0 [&_[data-slot=table-container]]:max-h-[calc(100vh-230px)]">
              <TooltipProvider delayDuration={150}>
                <DataTable
                  columns={columns}
                  data={filteredData}
                  pageSize={50}
                  compactPagination
                  resetPageKey={`${JSON.stringify(filters)}|${searchText}`}
                  emptyMessage="No enquiries found"
                  // Smaller header text (sort buttons included) so the
                  // columns can be narrower.
                  headerClassName="bg-gradient-to-r from-amber-500 to-orange-600 [&_th]:text-[11px] [&_th]:tracking-normal [&_th_button]:text-[11px] [&_th_button]:gap-0.5 [&_th_button_svg]:ml-0 [&_th_svg]:size-3!"
                />
              </TooltipProvider>
            </CardContent>
          </Card>
        )}

        {/* Create / Edit Dialog */}
        <EnquiryFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          enquiry={editingEnquiry}
          courseOptions={courseOptions}
          coursesLoading={coursesLoading}
          assigneeOptions={assigneeOptions}
          onSubmit={onSubmit}
          isPending={isSaving}
        />

        {/* Send Email Dialog */}
        <Dialog open={emailDialog} onOpenChange={setEmailDialog}>
          <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-3xl">
            <DialogHeader className="shrink-0">
              <DialogTitle>
                Send Email
                {emailTargetIds.length > 1
                  ? ` to ${emailTargetIds.length} enquiries`
                  : ""}
              </DialogTitle>
            </DialogHeader>
            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              <div className="space-y-1">
                <Label>Subject</Label>
                <Input
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder="Email subject"
                />
              </div>
              <div className="space-y-1">
                <Label>Body</Label>
                <HtmlCodeEditor
                  value={emailBody}
                  onChange={setEmailBody}
                  placeholder="Write your message..."
                />
              </div>
            </div>
            <div className="flex shrink-0 justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEmailDialog(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => sendEmailMutation.mutate()}
                loading={sendEmailMutation.isPending}
                disabled={!emailSubject.trim() || !emailBody.trim()}
              >
                {sendEmailMutation.isPending ? "Sending..." : "Send"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation */}
        <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Enquiry?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. This will permanently delete the
                enquiry record.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => deleteId && deleteMutation.mutate(deleteId)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </PageTransition>
  );
}
