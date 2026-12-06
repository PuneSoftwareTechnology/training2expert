import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Download, Star, MapPin, Briefcase, Users, CheckSquare,
  Mail, User, ExternalLink, Trash2, ListChecks, Search, GraduationCap,
} from 'lucide-react';
import { toast } from 'sonner';
import type { ColumnDef } from '@tanstack/react-table';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { DataTable, SortableHeader, serialNumberColumn } from '@/components/ui/data-table';
import { FilterActions } from '@/components/ui/filter-actions';
import { TableSkeleton } from '@/components/loaders/TableSkeleton';
import { QueryError } from '@/components/errors/QueryError';
import { PageTransition } from '@/components/animations/PageTransition';
import { recruiterService } from '@/services/recruiter.service';
import { getErrorMessage } from '@/services/api';
import { RECRUITER_DOWNLOAD_LIMIT } from '@/constants/courses';
import { CANDIDATE_EMAIL_SUBJECT } from '@/constants/email';
import { formatExperience } from '@/utils/format';
import { ProfileDialog } from './ProfileDialog';
import type { RecruiterCandidate } from '@/types/student.types';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, usePagination } from '@/hooks/usePagination';
import { getTechnicalScore, scorePillClass } from '@/utils/technical-score';
import { NOTICE_PERIOD_OPTIONS, formatCtc, noticePeriodLabel } from '@/constants/notice-period';
import { CV_STATUS_FILTERS } from '@/constants/cv-status';
import type { CvStatusFilter } from '@/types/admin.types';

const EXP_YEAR_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20] as const;
const TECH_SCORE_OPTIONS = [30, 40, 50, 60, 70, 80, 90] as const;
const COMM_SCORE_OPTIONS = [3, 4, 5, 6, 7, 8, 9] as const;
/** "Max CTC" filter choices, lakhs per annum */
const MAX_CTC_OPTIONS = [3, 5, 8, 10, 15, 20, 30] as const;

const INITIAL_FILTERS = {
  course: '',
  city: '',
  area: '',
  minExperience: '',
  maxExperience: '',
  minTechnicalScore: '',
  minCommunicationScore: '',
  maxCtc: '',
  maxNoticeDays: '',
  cvStatus: '',
};

/** The backend now sends hasCv instead of the CV link; older ones sent cvUrl. */
const hasCv = (c: RecruiterCandidate) => c.hasCv ?? Boolean(c.cvUrl);

interface Props {
  mode: 'candidates' | 'shortlist';
}

export function CandidateExplorer({ mode }: Props) {
  const isShortlistMode = mode === 'shortlist';
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [profileStudentId, setProfileStudentId] = useState<string | null>(null);
  const [showBulkRemove, setShowBulkRemove] = useState(false);
  const [pendingShortlistId, setPendingShortlistId] = useState<string | null>(null);
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);

  const setFilter = (key: keyof typeof INITIAL_FILTERS, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
  };

  const queryKey = isShortlistMode
    ? ['recruiter', 'shortlisted-candidates', filters]
    : ['recruiter', 'candidates', filters];

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey,
    queryFn: () =>
      recruiterService.getCandidates({
        course: filters.course || undefined,
        city: filters.city || undefined,
        area: filters.area || undefined,
        minExperience: filters.minExperience ? Number(filters.minExperience) : undefined,
        maxExperience: filters.maxExperience ? Number(filters.maxExperience) : undefined,
        minTechnicalScore: filters.minTechnicalScore ? Number(filters.minTechnicalScore) : undefined,
        minCommunicationScore: filters.minCommunicationScore ? Number(filters.minCommunicationScore) : undefined,
        maxCtc: filters.maxCtc ? Number(filters.maxCtc) : undefined,
        // "0" (Immediate) is a real choice
        maxNoticeDays: filters.maxNoticeDays !== '' ? Number(filters.maxNoticeDays) : undefined,
        cvStatus: (filters.cvStatus || undefined) as CvStatusFilter | undefined,
        shortlistedOnly: isShortlistMode,
      }),
  });

  const { data: downloadCount } = useQuery({
    queryKey: ['recruiter', 'download-count'],
    queryFn: recruiterService.getDownloadCount,
  });

  const invalidateLists = () => {
    queryClient.invalidateQueries({ queryKey: ['recruiter', 'candidates'] });
    queryClient.invalidateQueries({ queryKey: ['recruiter', 'shortlisted-candidates'] });
    queryClient.invalidateQueries({ queryKey: ['recruiter', 'shortlist'] });
  };

  const shortlistMutation = useMutation({
    mutationFn: recruiterService.shortlistCandidate,
    onSuccess: () => { invalidateLists(); toast.success('Candidate shortlisted'); },
    onError: (err) => toast.error(getErrorMessage(err)),
    onSettled: () => setPendingShortlistId(null),
  });

  const bulkShortlistMutation = useMutation({
    mutationFn: recruiterService.bulkShortlist,
    onSuccess: (result) => {
      invalidateLists();
      setSelectedIds(new Set());
      toast.success(`${result.shortlisted} candidate(s) shortlisted${result.skipped ? `, ${result.skipped} skipped` : ''}`);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const removeMutation = useMutation({
    mutationFn: recruiterService.removeShortlist,
    onSuccess: () => { invalidateLists(); toast.success('Candidate removed from shortlist'); },
    onError: (err) => toast.error(getErrorMessage(err)),
    onSettled: () => setPendingRemoveId(null),
  });

  const bulkRemoveMutation = useMutation({
    mutationFn: recruiterService.bulkRemoveShortlist,
    onSuccess: (result) => {
      invalidateLists();
      setSelectedIds(new Set());
      toast.success(`${result.removed} candidate(s) removed from shortlist`);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const [emailDialog, setEmailDialog] = useState(false);
  const [emailMode, setEmailMode] = useState<'single' | 'bulk'>('single');
  const [emailTargetId, setEmailTargetId] = useState('');
  const [emailTargetName, setEmailTargetName] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  const sendEmailMutation = useMutation({
    mutationFn: () => recruiterService.sendEmail(emailTargetId, emailSubject, emailBody),
    onSuccess: () => { toast.success('Email sent'); setEmailDialog(false); },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const bulkEmailMutation = useMutation({
    mutationFn: () => recruiterService.bulkSendEmail(Array.from(selectedIds), emailSubject, emailBody),
    onSuccess: (result) => {
      toast.success(`Email sent to ${result.sent} candidate${result.sent !== 1 ? 's' : ''}${result.failed ? `, ${result.failed} failed` : ''}`);
      setEmailDialog(false);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const openEmailDialog = (candidate: RecruiterCandidate) => {
    setEmailMode('single');
    setEmailTargetId(candidate.id);
    setEmailTargetName(candidate.name);
    setEmailSubject(CANDIDATE_EMAIL_SUBJECT);
    setEmailBody('');
    setEmailDialog(true);
  };

  const openBulkEmailDialog = () => {
    setEmailMode('bulk');
    setEmailSubject(CANDIDATE_EMAIL_SUBJECT);
    setEmailBody('');
    setEmailDialog(true);
  };

  const courses = data?.courses ?? [];
  const cities = data?.cities ?? [];
  const areas = data?.areas ?? [];
  const allCandidates = data?.items;
  // The backend returns every match; search narrows it in the browser
  const candidates = useMemo(() => {
    const list = allCandidates ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) =>
      [c.name, c.education, c.course, c.city, c.area].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [allCandidates, searchQuery]);
  // Mobile cards show one page at a time; the desktop table paginates itself
  const mobilePage = usePagination(candidates, JSON.stringify({ filters, searchQuery }));

  // In candidates mode, only non-shortlisted rows are selectable.
  // In shortlist mode, every row is selectable (all are shortlisted by definition).
  const selectableCandidates = isShortlistMode
    ? candidates
    : candidates.filter((c) => !c.isShortlisted);
  const allSelected = selectableCandidates.length > 0 && selectableCandidates.every((c) => selectedIds.has(c.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(selectableCandidates.map((c) => c.id)));
  };

  const handleBulkShortlist = () => {
    const items = candidates
      .filter((c) => selectedIds.has(c.id) && !c.isShortlisted)
      .map((c) => ({ studentId: c.id, course: c.course }));
    if (items.length === 0) return;
    bulkShortlistMutation.mutate(items);
  };

  const handleBulkRemove = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    bulkRemoveMutation.mutate(ids);
    setShowBulkRemove(false);
  };

  const isLimitReached = (downloadCount?.used ?? 0) >= RECRUITER_DOWNLOAD_LIMIT;

  const handleDownload = async (studentId: string) => {
    if (isLimitReached) { toast.error('Download limit reached'); return; }
    try {
      const result = await recruiterService.downloadCv(studentId);
      window.open(result.signedUrl, '_blank');
      queryClient.invalidateQueries({ queryKey: ['recruiter', 'download-count'] });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const renderRowAction = (c: RecruiterCandidate) => {
    if (isShortlistMode) {
      const isPending = pendingRemoveId === c.id && removeMutation.isPending;
      return (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" size="sm" loading={isPending} className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700">
              {!isPending && <Trash2 className="mr-1 h-3.5 w-3.5" />} Remove
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove from shortlist?</AlertDialogTitle>
              <AlertDialogDescription>
                This will remove <span className="font-medium text-foreground">{c.name}</span> from your shortlist.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => { setPendingRemoveId(c.id); removeMutation.mutate(c.id); }}
              >
                Remove
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      );
    }
    if (!c.isShortlisted) {
      const isPending = pendingShortlistId === c.id && shortlistMutation.isPending;
      return (
        <Button
          variant="default"
          size="sm"
          loading={isPending}
          onClick={() => { setPendingShortlistId(c.id); shortlistMutation.mutate({ studentId: c.id, course: c.course }); }}
        >
          {!isPending && <Star className="mr-1 h-3.5 w-3.5" />} Shortlist
        </Button>
      );
    }
    return <Badge variant="outline" className="text-xs text-green-600 border-green-600">Shortlisted</Badge>;
  };

  const columns: ColumnDef<RecruiterCandidate>[] = [
    { ...serialNumberColumn<RecruiterCandidate>(), header: 'S.', meta: { className: 'w-px' } },
    {
      id: 'select', enableSorting: false, meta: { className: 'w-px' },
      header: () => (
        <Checkbox checked={allSelected} onCheckedChange={toggleSelectAll} aria-label="Select all" />
      ),
      cell: ({ row }) => {
        const c = row.original;
        if (!isShortlistMode && c.isShortlisted) return null;
        return (
          <Checkbox
            checked={selectedIds.has(c.id)}
            onCheckedChange={() => toggleSelect(c.id)}
            aria-label={`Select ${c.name}`}
          />
        );
      },
    },
    {
      accessorKey: 'name',
      header: ({ column }) => <SortableHeader column={column} title="Name" />,
      cell: ({ getValue }) => <span className="font-medium">{getValue<string>()}</span>,
    },
    // Highest qualification (e.g. MBA, else B.Tech)
    { accessorKey: 'education', header: 'Education', cell: ({ getValue }) => getValue<string>() ?? '-' },
    // Recruiters see the course as the candidate's skill. Course Status is
    // hidden from them; completed candidates are simply listed first.
    { accessorKey: 'course', header: 'Skill' },
    { accessorKey: 'city', header: 'City', cell: ({ getValue }) => getValue<string>() ?? '-' },
    { accessorKey: 'area', header: 'Area', cell: ({ getValue }) => getValue<string>() ?? '-' },
    {
      id: 'experience', header: 'Exp', meta: { className: 'w-px' },
      accessorFn: (row) => row.itExperienceYears,
      cell: ({ row }) => <span className="whitespace-nowrap">{formatExperience(row.original.itExperienceYears, row.original.itExperienceMonths)}</span>,
    },
    {
      id: 'currentCtc', header: 'CTC', meta: { className: 'w-px' },
      accessorFn: (row) => row.currentCtc ?? -1,
      cell: ({ row }) => <span className="whitespace-nowrap">{formatCtc(row.original.currentCtc)}</span>,
    },
    {
      id: 'noticePeriod', header: 'Notice', meta: { className: 'w-px' },
      accessorFn: (row) => row.noticePeriodDays ?? -1,
      cell: ({ row }) => <span className="whitespace-nowrap">{noticePeriodLabel(row.original.noticePeriodDays)}</span>,
    },
    {
      id: 'technicalScore', header: 'Tech. Score', enableSorting: false, meta: { className: 'w-px' },
      cell: ({ row }) => {
        const tech = getTechnicalScore(row.original);
        return (
          <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${scorePillClass(tech.pct)}`}>
            {tech.text}
          </span>
        );
      },
    },
    {
      id: 'communicationScore', header: 'Comm. Skill', enableSorting: false, meta: { className: 'w-px' },
      cell: ({ row }) => {
        const score = Number(row.original.communicationScore);
        return (
          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${scorePillClass(score * 10)}`}>
            {score}/10
          </span>
        );
      },
    },
    {
      id: 'project', header: 'Project', enableSorting: false, meta: { className: 'w-px' },
      cell: ({ row }) => {
        const c = row.original;
        if (!c.projectUrl) return <span className="text-muted-foreground">-</span>;
        return (
          <Button variant="outline" size="sm" asChild>
            <a href={c.projectUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1 h-3.5 w-3.5" /> View
            </a>
          </Button>
        );
      },
    },
    {
      id: 'profile', header: 'Profile', enableSorting: false, meta: { className: 'w-px' },
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-primary"
          title="View Profile"
          onClick={() => setProfileStudentId(row.original.id)}
        >
          <User className="h-3.5 w-3.5" />
        </Button>
      ),
    },
    {
      id: 'actions', header: 'Actions', enableSorting: false, meta: { className: 'w-px' },
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div className="flex gap-1.5">
            {hasCv(c) && (
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleDownload(c.id)} disabled={isLimitReached}
                title={isLimitReached ? 'Download limit reached' : 'Download CV'} aria-label={`Download CV of ${c.name}`}>
                <Download className="h-3.5 w-3.5" />
              </Button>
            )}
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => openEmailDialog(c)} title="Send Email" aria-label={`Send email to ${c.name}`}>
              <Mail className="h-3.5 w-3.5" />
            </Button>
            {renderRowAction(c)}
          </div>
        );
      },
    },
  ];

  if (isError) return <QueryError error={error} onRetry={refetch} />;

  const filterCardClass = isShortlistMode
    ? 'border-emerald-200/70 bg-gradient-to-r from-emerald-100 to-teal-100'
    : 'border-indigo-200/70 bg-gradient-to-r from-indigo-100 to-sky-100';
  const tableHeaderClass = isShortlistMode
    ? 'bg-gradient-to-r from-emerald-600 to-teal-600'
    : 'bg-gradient-to-r from-indigo-600 to-sky-600';
  const emptyIcon = isShortlistMode ? ListChecks : Users;
  const emptyMsg = isShortlistMode ? 'No shortlisted candidates match your filters' : 'No candidates found';

  return (
    <PageTransition>
      <div className="space-y-3">
        {/* Filters + Bulk Actions */}
        <Card className={filterCardClass}>
          <CardContent className="px-3 py-2.5">
            {/* All filters on one row from laptop width (each one shrinks to share it);
                wraps on smaller screens */}
            <div className="flex flex-col gap-2 lg:flex-row lg:items-end">
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end lg:min-w-0 lg:flex-1 lg:flex-nowrap">
                <div className="min-w-0 space-y-0.5 sm:min-w-24 sm:flex-1 lg:min-w-0">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">Skill</Label>
                  <Select value={filters.course || 'ALL'} onValueChange={(v) => setFilter('course', v === 'ALL' ? '' : v)}>
                    <SelectTrigger className="h-8 w-full bg-white text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {courses.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-0.5 sm:min-w-24 sm:flex-1 lg:min-w-0">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">City</Label>
                  <Select value={filters.city || 'ALL'} onValueChange={(v) => setFilter('city', v === 'ALL' ? '' : v)}>
                    <SelectTrigger className="h-8 w-full bg-white text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {cities.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-0.5 sm:min-w-24 sm:flex-1 lg:min-w-0">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">Area</Label>
                  <Select value={filters.area || 'ALL'} onValueChange={(v) => setFilter('area', v === 'ALL' ? '' : v)}>
                    <SelectTrigger className="h-8 w-full bg-white text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {areas.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-0.5 sm:min-w-24 sm:flex-1 lg:min-w-0">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">Min Exp</Label>
                  <Select value={filters.minExperience || 'ALL'} onValueChange={(v) => setFilter('minExperience', v === 'ALL' ? '' : v)}>
                    <SelectTrigger className="h-8 w-full bg-white text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {EXP_YEAR_OPTIONS.map((y) => <SelectItem key={y} value={String(y)}>{y} yrs</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-0.5 sm:min-w-24 sm:flex-1 lg:min-w-0">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">Max Exp</Label>
                  <Select value={filters.maxExperience || 'ALL'} onValueChange={(v) => setFilter('maxExperience', v === 'ALL' ? '' : v)}>
                    <SelectTrigger className="h-8 w-full bg-white text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {EXP_YEAR_OPTIONS.map((y) => <SelectItem key={y} value={String(y)}>{y} yrs</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-0.5 sm:min-w-24 sm:flex-1 lg:min-w-0">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">Min Tech</Label>
                  <Select value={filters.minTechnicalScore || 'ALL'} onValueChange={(v) => setFilter('minTechnicalScore', v === 'ALL' ? '' : v)}>
                    <SelectTrigger className="h-8 w-full bg-white text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {TECH_SCORE_OPTIONS.map((s) => <SelectItem key={s} value={String(s)}>{s}%+</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-0.5 sm:min-w-24 sm:flex-1 lg:min-w-0">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">Min Comm</Label>
                  <Select value={filters.minCommunicationScore || 'ALL'} onValueChange={(v) => setFilter('minCommunicationScore', v === 'ALL' ? '' : v)}>
                    <SelectTrigger className="h-8 w-full bg-white text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {COMM_SCORE_OPTIONS.map((s) => <SelectItem key={s} value={String(s)}>{s}+/10</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-0.5 sm:min-w-24 sm:flex-1 lg:min-w-0">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">Max CTC</Label>
                  <Select value={filters.maxCtc || 'ALL'} onValueChange={(v) => setFilter('maxCtc', v === 'ALL' ? '' : v)}>
                    <SelectTrigger className="h-8 w-full bg-white text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {MAX_CTC_OPTIONS.map((c) => <SelectItem key={c} value={String(c)}>Up to {c} LPA</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-0.5 sm:min-w-24 sm:flex-1 lg:min-w-0">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">Notice</Label>
                  <Select value={filters.maxNoticeDays === '' ? 'ALL' : filters.maxNoticeDays} onValueChange={(v) => setFilter('maxNoticeDays', v === 'ALL' ? '' : v)}>
                    <SelectTrigger className="h-8 w-full bg-white text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {NOTICE_PERIOD_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={String(o.value)}>
                          {o.value === 0 ? 'Immediate' : `Up to ${o.label}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-0.5 sm:min-w-24 sm:flex-1 lg:min-w-0">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">CV</Label>
                  <Select value={filters.cvStatus || 'ALL'} onValueChange={(v) => setFilter('cvStatus', v === 'ALL' ? '' : v)}>
                    <SelectTrigger className="h-8 w-full bg-white text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      {CV_STATUS_FILTERS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-2 space-y-0.5 sm:min-w-40 sm:flex-[1.6] lg:min-w-28">
                  <Label className="block truncate text-[11px] font-semibold text-foreground/70">Search</Label>
                  <div className="relative">
                    <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Name, skill, education, city..."
                      className="h-8 w-full bg-white pl-7 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="ml-auto flex shrink-0 items-center gap-2">
                <Badge
                  variant="outline"
                  className={
                    isShortlistMode
                      ? 'h-8 border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700'
                      : 'h-8 border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700'
                  }
                >
                  {candidates.length} {candidates.length === 1 ? 'candidate' : 'candidates'}
                </Badge>
                <FilterActions
                  onReset={() => { setFilters(INITIAL_FILTERS); setSearchQuery(''); }}
                  onRefresh={() => refetch()}
                  isFetching={isFetching}
                />
              </div>
            </div>

            {/* Bulk actions row */}
            {selectedIds.size > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-indigo-100 pt-2">
                <span className="text-xs font-medium text-muted-foreground">
                  {selectedIds.size} selected
                </span>
                <Button variant="outline" size="sm" className="h-8" onClick={() => setSelectedIds(new Set())}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="h-8 bg-blue-600 text-white hover:bg-blue-700"
                  onClick={openBulkEmailDialog}
                >
                  <Mail className="mr-1 h-3.5 w-3.5" /> Email {selectedIds.size}
                </Button>
                {isShortlistMode ? (
                  <AlertDialog open={showBulkRemove} onOpenChange={setShowBulkRemove}>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive" size="sm" className="h-8">
                        <Trash2 className="mr-1 h-3.5 w-3.5" /> Remove
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Remove {selectedIds.size} candidate{selectedIds.size > 1 ? 's' : ''} from shortlist?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This will remove the selected candidates from your shortlist. This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={handleBulkRemove}
                        >
                          Remove {selectedIds.size}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                ) : (
                  <Button size="sm" className="h-8" onClick={handleBulkShortlist} loading={bulkShortlistMutation.isPending}>
                    {!bulkShortlistMutation.isPending && <CheckSquare className="mr-1 h-3.5 w-3.5" />}
                    Shortlist
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Results */}
        {isLoading ? (
          <TableSkeleton rows={6} columns={12} />
        ) : candidates.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
              {(() => { const Icon = emptyIcon; return <Icon className="h-10 w-10 text-muted-foreground" />; })()}
              <p className="text-muted-foreground">{emptyMsg}</p>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Desktop table: same as Enquiry - fixed height, scrolls inside,
                header row and page / rows bar stay in view */}
            <div className="hidden md:block">
              <Card className={`gap-0 overflow-hidden py-0 ${isShortlistMode ? 'border-emerald-200/60' : 'border-indigo-200/60'}`}>
                <CardContent className="p-0 [&_[data-slot=table-container]]:max-h-[calc(100vh-230px)]">
                  <DataTable
                    columns={columns}
                    data={candidates}
                    pageSize={DEFAULT_PAGE_SIZE}
                    resetPageKey={JSON.stringify({ filters, searchQuery })}
                    wrapHeaders
                    // Tighter cell padding, like the admin Candidate report
                    tableClassName="text-xs [&_td]:px-1.5 [&_th]:px-1.5"
                    emptyMessage={emptyMsg}
                    headerClassName={tableHeaderClass}
                  />
                </CardContent>
              </Card>
            </div>

            {/* Mobile cards */}
            <div className="space-y-2 md:hidden">
              {selectableCandidates.length > 0 && (
                <div className="flex items-center gap-2 px-1">
                  <Checkbox checked={allSelected} onCheckedChange={toggleSelectAll} aria-label="Select all" />
                  <span className="text-xs text-muted-foreground">Select all</span>
                </div>
              )}
              {mobilePage.pageItems.map((c, index) => (
                <Card key={`${c.id}-${c.course}`} className={selectedIds.has(c.id) ? 'border-primary/50 bg-primary/5' : ''}>
                  <CardContent className="p-3">
                    <div className="flex items-start gap-2">
                      {(isShortlistMode || !c.isShortlisted) && (
                        <Checkbox
                          checked={selectedIds.has(c.id)}
                          onCheckedChange={() => toggleSelect(c.id)}
                          className="mt-0.5"
                          aria-label={`Select ${c.name}`}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold">
                            <span className="text-muted-foreground mr-1">{mobilePage.pageStart + index + 1}.</span>
                            {c.name}
                          </p>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 text-primary"
                              title="View Profile"
                              onClick={() => setProfileStudentId(c.id)}
                            >
                              <User className="h-3 w-3" />
                            </Button>
                            {!isShortlistMode && c.isShortlisted && (
                              <Badge variant="outline" className="shrink-0 text-[10px] px-1.5 py-0 text-green-600 border-green-600">Shortlisted</Badge>
                            )}
                          </div>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Briefcase className="h-3 w-3" /> {c.course}
                          </span>
                          {c.education && (
                            <span className="flex items-center gap-1">
                              <GraduationCap className="h-3 w-3" /> {c.education}
                            </span>
                          )}
                          {c.city && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3" /> {c.city}
                            </span>
                          )}
                          {c.area && <span>Area: {c.area}</span>}
                          <span>Exp: {formatExperience(c.itExperienceYears, c.itExperienceMonths)}</span>
                          {c.currentCtc != null && <span>CTC: {formatCtc(c.currentCtc)}</span>}
                          {c.noticePeriodDays != null && <span>Notice: {noticePeriodLabel(c.noticePeriodDays)}</span>}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 font-medium ${scorePillClass(getTechnicalScore(c).pct)}`}>
                            Technical: {getTechnicalScore(c).text}
                          </span>
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 font-medium ${scorePillClass(Number(c.communicationScore) * 10)}`}>
                            Communication: {Number(c.communicationScore)}/10
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {hasCv(c) && (
                            <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={() => handleDownload(c.id)} disabled={isLimitReached}>
                              <Download className="mr-1 h-3 w-3" /> CV
                            </Button>
                          )}
                          <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={() => openEmailDialog(c)}>
                            <Mail className="mr-1 h-3 w-3" /> Email
                          </Button>
                          {c.projectUrl && (
                            <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" asChild>
                              <a href={c.projectUrl} target="_blank" rel="noopener noreferrer">
                                <ExternalLink className="mr-1 h-3 w-3" /> Project
                              </a>
                            </Button>
                          )}
                          {isShortlistMode ? (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  loading={pendingRemoveId === c.id && removeMutation.isPending}
                                  className="h-7 flex-1 text-xs border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                                >
                                  {!(pendingRemoveId === c.id && removeMutation.isPending) && <Trash2 className="mr-1 h-3 w-3" />} Remove
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Remove from shortlist?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This will remove <span className="font-medium text-foreground">{c.name}</span> from your shortlist.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                    onClick={() => { setPendingRemoveId(c.id); removeMutation.mutate(c.id); }}
                                  >
                                    Remove
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          ) : (
                            !c.isShortlisted && (
                              <Button
                                variant="default"
                                size="sm"
                                className="h-7 flex-1 text-xs"
                                loading={pendingShortlistId === c.id && shortlistMutation.isPending}
                                onClick={() => { setPendingShortlistId(c.id); shortlistMutation.mutate({ studentId: c.id, course: c.course }); }}
                              >
                                {!(pendingShortlistId === c.id && shortlistMutation.isPending) && <Star className="mr-1 h-3 w-3" />} Shortlist
                              </Button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="md:hidden">
              <TablePagination {...mobilePage} />
            </div>
          </>
        )}

        {/* Email Dialog (single or bulk) */}
        <Dialog open={emailDialog} onOpenChange={setEmailDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {emailMode === 'bulk'
                  ? `Send Email to ${selectedIds.size} candidate${selectedIds.size !== 1 ? 's' : ''}`
                  : `Send Email to ${emailTargetName}`}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Subject</Label>
                <Input value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} placeholder="Enter subject..." />
              </div>
              <div className="space-y-1">
                <Label>Body</Label>
                <Textarea value={emailBody} onChange={(e) => setEmailBody(e.target.value)} rows={4} placeholder="Enter email body..." />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setEmailDialog(false)}>Cancel</Button>
                <Button
                  onClick={() => emailMode === 'bulk' ? bulkEmailMutation.mutate() : sendEmailMutation.mutate()}
                  loading={emailMode === 'bulk' ? bulkEmailMutation.isPending : sendEmailMutation.isPending}
                  disabled={!emailSubject.trim() || !emailBody.trim()}
                >
                  {(emailMode === 'bulk' ? bulkEmailMutation.isPending : sendEmailMutation.isPending) ? 'Sending...' : 'Send'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Profile Dialog */}
        <ProfileDialog
          studentId={profileStudentId || ''}
          open={!!profileStudentId}
          onOpenChange={(open) => { if (!open) setProfileStudentId(null); }}
        />
      </div>
    </PageTransition>
  );
}
