import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  MessageSquare,
  FileText,
  Lightbulb,
  Star,
  ExternalLink,
  BookOpen,
  UserCheck,
  Loader2,
  Check,
  Pencil,
  RotateCcw,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { adminService } from "@/services/admin.service";
import { getErrorMessage } from "@/services/api";
import { useAuthStore } from "@/store/auth.store";
import { ROLES } from "@/constants/roles";
import type { Evaluation, TestScore } from "@/types/student.types";

interface EvaluationDialogProps {
  studentId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function EvaluationDialog({
  studentId,
  open,
  onOpenChange,
}: EvaluationDialogProps) {
  // Reuse the same profile query — react-query caches by key
  const { data: profile, isLoading } = useQuery({
    queryKey: ["admin", "student-profile", studentId],
    queryFn: () => adminService.getStudentProfile(studentId),
    enabled: open && !!studentId,
  });

  const evaluations = profile?.evaluations ?? [];
  const studentName = profile?.name;
  const studentPhoto = profile?.profilePhoto;

  // Compute aggregate scores across all evaluations
  const totalScored = evaluations.reduce(
    (sum, e) => sum + e.technicalMarksScored,
    0,
  );
  const totalPossible = evaluations.reduce(
    (sum, e) => sum + e.technicalTotalMarks,
    0,
  );
  const avgTechnicalPct =
    totalPossible > 0 ? Math.round((totalScored / totalPossible) * 100) : 0;
  // Admin-entered technical scores (out of 10) win over test marks
  const ratedTechnical = evaluations.filter((e) => Number(e.technicalScore ?? 0) > 0);
  const avgTechnicalRating =
    ratedTechnical.length > 0
      ? +(
          ratedTechnical.reduce((sum, e) => sum + Number(e.technicalScore), 0) /
          ratedTechnical.length
        ).toFixed(1)
      : null;
  // Unrated courses are listed with 0 so they can be rated; leave them out
  const ratedCommunication = evaluations.filter((e) => Number(e.communicationScore) > 0);
  const avgCommunication =
    ratedCommunication.length > 0
      ? +(
          ratedCommunication.reduce((sum, e) => sum + Number(e.communicationScore), 0) /
          ratedCommunication.length
        ).toFixed(1)
      : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-2xl p-0 overflow-hidden"
        showCloseButton={false}
      >
        {/* Custom close button — visible on dark header */}
        <button
          onClick={() => onOpenChange(false)}
          className="absolute top-3 right-3 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-gray-800 text-white shadow-md transition-colors hover:bg-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-500"
        >
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </button>
        <DialogHeader className="sr-only">
          <DialogTitle>Evaluation Details</DialogTitle>
          <DialogDescription>
            View technical scores, communication skill, project submissions,
            and trainer remarks for this student. Technical score and
            communication skill are editable by admins.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-4 p-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 animate-pulse rounded-full bg-muted" />
              <div className="space-y-2">
                <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                <div className="h-3 w-24 animate-pulse rounded bg-muted" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="h-20 animate-pulse rounded-lg bg-muted" />
              <div className="h-20 animate-pulse rounded-lg bg-muted" />
            </div>
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-4 w-full animate-pulse rounded bg-muted"
              />
            ))}
          </div>
        ) : profile ? (
          <ScrollArea className="max-h-[80vh]">
            {/* Header */}
            <div className="flex items-center gap-3 border-b px-6 py-4">
              <Avatar className="h-11 w-11">
                {studentPhoto && (
                  <AvatarImage src={studentPhoto} alt={studentName ?? ""} />
                )}
                <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                  {studentName ? getInitials(studentName) : "?"}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="font-semibold leading-tight truncate">
                  {studentName || "Student"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {evaluations.length > 0
                    ? `${evaluations.length} course${evaluations.length > 1 ? "s" : ""}`
                    : "No courses yet"}
                </p>
              </div>
              <Badge variant="secondary" className="ml-auto mr-8 text-[10px]">
                Evaluation
              </Badge>
            </div>

            {/* Stat Cards — only when evaluations exist */}
            {evaluations.length > 0 && (
              <div className="grid grid-cols-2 gap-3 px-6 py-4">
                <div className="rounded-xl border-2 border-blue-200 bg-blue-50/50 p-3 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                    Technical Score
                  </p>
                  {avgTechnicalRating !== null ? (
                    <p className="mt-1 text-2xl font-bold text-blue-700">
                      {avgTechnicalRating}
                      <span className="text-sm font-normal text-blue-500">/10</span>
                    </p>
                  ) : (
                    <p className="mt-1 text-2xl font-bold text-blue-700">
                      {totalScored}/{totalPossible}{" "}
                      <span className="text-xs text-blue-500">({avgTechnicalPct}%)</span>
                    </p>
                  )}
                </div>
                <div className="rounded-xl border-2 border-amber-200 bg-amber-50/50 p-3 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
                    Communication Skill
                  </p>
                  <p className="mt-1 text-2xl font-bold text-amber-700">
                    {avgCommunication}
                    <span className="text-sm font-normal text-amber-500">
                      /10
                    </span>
                  </p>
                </div>
              </div>
            )}

            {/* Project Submissions */}
            {profile.projectSubmissions &&
              profile.projectSubmissions.length > 0 && (
                <div className="px-6 pb-2">
                  <div className="mb-2 flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-emerald-600" />
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Project Submissions
                    </p>
                    <Badge
                      variant="secondary"
                      className="text-[10px] px-1.5 py-0"
                    >
                      {profile.projectSubmissions.length} Project
                      {profile.projectSubmissions.length > 1 ? "s" : ""}
                    </Badge>
                  </div>
                  <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/50 p-3">
                    <div className="grid grid-cols-2 gap-2">
                      {profile.projectSubmissions.map((project, idx) => (
                        <Button
                          key={project.id}
                          variant="outline"
                          size="sm"
                          className="h-auto justify-start gap-2 bg-white py-2"
                          onClick={() => window.open(project.url, "_blank")}
                        >
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-100">
                            <FileText className="h-3.5 w-3.5 text-emerald-600" />
                          </div>
                          <div className="text-left min-w-0 flex-1">
                            <p className="text-xs font-medium truncate">
                              {project.originalFilename || `Project ${idx + 1}`}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {new Date(project.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <ExternalLink className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

            {/* Per-course evaluations */}
            {evaluations.length > 0 ? (
              <div className="space-y-4 px-6 pb-6">
                {evaluations.map((evaluation) => (
                  <EvaluationCard
                    key={evaluation.enrollmentId}
                    evaluation={evaluation}
                    studentId={studentId}
                  />
                ))}
              </div>
            ) : (
              <div className="py-8 text-center">
                <BookOpen className="mx-auto h-8 w-8 text-muted-foreground/30" />
                <p className="mt-2 text-xs text-muted-foreground">
                  No courses to evaluate yet
                </p>
              </div>
            )}
          </ScrollArea>
        ) : (
          <div className="py-16 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">
              No data found for this student.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Evaluation Card
// ---------------------------------------------------------------------------

function EvaluationCard({
  evaluation,
  studentId,
}: {
  evaluation: Evaluation;
  studentId: string;
}) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canEdit =
    user?.role === ROLES.ADMIN || user?.role === ROLES.SUPER_ADMIN;

  // Editable states for scope and remark
  const [editingScope, setEditingScope] = useState(false);
  const [editingRemark, setEditingRemark] = useState(false);
  const [scopeValue, setScopeValue] = useState(
    evaluation.scopeForImprovement ?? "",
  );
  const [remarkValue, setRemarkValue] = useState(
    evaluation.trainerRemark ?? "",
  );

  useEffect(() => {
    setScopeValue(evaluation.scopeForImprovement ?? "");
    setRemarkValue(evaluation.trainerRemark ?? "");
  }, [evaluation.scopeForImprovement, evaluation.trainerRemark]);

  // Saves by course, creating the evaluation the first time a course is rated
  const updateMutation = useMutation({
    mutationFn: (data: Partial<Evaluation>) =>
      adminService.updateEnrollmentEvaluation(evaluation.enrollmentId, data),
    onSuccess: (_data, variables) => {
      const msg =
        variables.communicationScore !== undefined
          ? "Communication skill updated"
          : variables.technicalScore !== undefined
            ? "Technical score updated"
          : variables.scopeForImprovement !== undefined
            ? "Scope for improvement updated"
            : "Trainer remark updated";
      toast.success(msg);
      queryClient.invalidateQueries({
        queryKey: ["admin", "student-profile", studentId],
      });
      // Candidate Report shows the scores too
      queryClient.invalidateQueries({ queryKey: ["admin", "reports"] });
      setEditingScope(false);
      setEditingRemark(false);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const handleSaveScope = () => {
    updateMutation.mutate({ scopeForImprovement: scopeValue });
  };

  const handleSaveRemark = () => {
    updateMutation.mutate({ trainerRemark: remarkValue });
  };

  return (
    <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
      {/* Course Header */}
      <div className="flex items-center gap-2 bg-gradient-to-r from-slate-700 to-slate-800 px-4 py-2.5">
        <BookOpen className="h-3.5 w-3.5 text-white/80" />
        <span className="text-sm font-semibold text-white">
          {evaluation.courseName}
        </span>
      </div>

      {/* ─────────────────────────────────────────────────────────── */}
      {/* SECTION 1 — Technical Score & Communication Skill         */}
      {/* ─────────────────────────────────────────────────────────── */}
      <div className="border-b-2 border-blue-100">
        {/* Section header */}
        <div className="flex items-center gap-2 bg-gradient-to-r from-blue-50 to-indigo-50 px-4 py-2 border-b border-blue-100">
          <div className="flex h-5 w-5 items-center justify-center rounded-md bg-blue-500/10">
            <Star className="h-3 w-3 text-blue-600" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
            Technical Score
          </p>
        </div>

        {/* Technical score — rated directly by admins, like communication */}
        <div className="px-4 py-3 border-b border-blue-100">
          <StarRating
            label="Technical Score"
            value={Number(evaluation.technicalScore ?? 0)}
            canEdit={canEdit}
            pending={
              updateMutation.isPending &&
              updateMutation.variables?.technicalScore !== undefined
            }
            onRate={(score) => updateMutation.mutate({ technicalScore: score })}
            tone="blue"
          />
        </div>

        {/* Module-wise Technical Scores */}
        {evaluation.testScores && evaluation.testScores.length > 0 ? (
          <div className="px-4 py-3 space-y-1 border-b border-blue-100">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-500">
                Module-wise Test Scores
              </p>
              <span className="text-[10px] font-semibold text-blue-600 tabular-nums">
                Total: {evaluation.technicalMarksScored}/{evaluation.technicalTotalMarks}
                {evaluation.technicalTotalMarks > 0 && (
                  <span className="ml-1 text-blue-400">
                    ({Math.round((evaluation.technicalMarksScored / evaluation.technicalTotalMarks) * 100)}%)
                  </span>
                )}
              </span>
            </div>
            {evaluation.testScores.map((ts) => (
              <TestScoreRow
                key={ts.testId}
                testScore={ts}
                studentId={studentId}
                canReset={canEdit}
              />
            ))}
          </div>
        ) : (
          <div className="px-4 py-3 border-b border-blue-100">
            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-500 mb-2">
              Test Marks
            </p>
            <div className="flex items-end gap-1.5">
              <span className="text-2xl font-bold text-blue-700 tabular-nums leading-none">
                {evaluation.technicalMarksScored}
              </span>
              <span className="text-sm text-blue-400 font-medium leading-none pb-0.5">
                / {evaluation.technicalTotalMarks}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-blue-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-400 to-blue-600 transition-all duration-500"
                style={{
                  width: `${evaluation.technicalTotalMarks > 0 ? Math.min((evaluation.technicalMarksScored / evaluation.technicalTotalMarks) * 100, 100) : 0}%`,
                }}
              />
            </div>
            <p className="mt-1 text-[10px] text-blue-400 tabular-nums">
              {evaluation.technicalTotalMarks > 0
                ? Math.round((evaluation.technicalMarksScored / evaluation.technicalTotalMarks) * 100)
                : 0}% achieved
            </p>
          </div>
        )}

        {/* Communication skill */}
        <div className="flex items-center gap-2 bg-gradient-to-r from-purple-50 to-fuchsia-50 px-4 py-2 border-y border-purple-100">
          <div className="flex h-5 w-5 items-center justify-center rounded-md bg-purple-500/10">
            <MessageSquare className="h-3 w-3 text-purple-600" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-purple-700">
            Communication Skill
          </p>
        </div>
        <div className="px-4 py-3">
          <StarRating
            label="Communication Skill"
            value={Number(evaluation.communicationScore ?? 0)}
            canEdit={canEdit}
            pending={
              updateMutation.isPending &&
              updateMutation.variables?.communicationScore !== undefined
            }
            onRate={(score) => updateMutation.mutate({ communicationScore: score })}
            tone="purple"
          />
        </div>

        {/* Module Scores (if available separately from test scores) */}
        {evaluation.moduleScores && evaluation.moduleScores.length > 0 && (
          <div className="border-t border-blue-100 px-4 py-3 space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 mb-2">
              Module Breakdown
            </p>
            {evaluation.moduleScores.map((mod) => (
              <MetricBar
                key={mod.moduleName}
                label={mod.moduleName}
                value={mod.score}
                max={100}
                suffix="%"
                color="bg-indigo-400"
              />
            ))}
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────── */}
      {/* SECTION 2 — Feedback & Growth                             */}
      {/* ─────────────────────────────────────────────────────────── */}
      <div>
        {/* Section header */}
        <div className="flex items-center gap-2 bg-gradient-to-r from-amber-50 to-orange-50 px-4 py-2 border-b border-amber-100">
          <div className="flex h-5 w-5 items-center justify-center rounded-md bg-amber-500/10">
            <Lightbulb className="h-3 w-3 text-amber-600" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            Feedback &amp; Growth
          </p>
        </div>

        <div className="space-y-4 p-4">
          {/* Scope for Improvement */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
              <p className="text-xs font-semibold text-amber-700">
                Scope for Improvement
              </p>
              {canEdit && !editingScope && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 ml-auto text-amber-500 hover:text-amber-700 hover:bg-amber-50"
                  onClick={() => setEditingScope(true)}
                >
                  <Pencil className="h-3 w-3" />
                </Button>
              )}
            </div>
            {editingScope ? (
              <div className="space-y-2">
                <Textarea
                  value={scopeValue}
                  onChange={(e) => setScopeValue(e.target.value)}
                  placeholder="Enter scope for improvement..."
                  className="min-h-[80px] text-sm border-amber-200 focus-visible:ring-amber-400"
                />
                <div className="flex gap-2 justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingScope(false);
                      setScopeValue(evaluation.scopeForImprovement ?? "");
                    }}
                    disabled={updateMutation.isPending}
                  >
                    <X className="h-3.5 w-3.5 mr-1" />
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleSaveScope}
                    disabled={updateMutation.isPending}
                    className="bg-amber-500 hover:bg-amber-600 text-white"
                  >
                    {updateMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5 mr-1" />
                    )}
                    Save
                  </Button>
                </div>
              </div>
            ) : evaluation.scopeForImprovement ? (
              <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-sm text-amber-900 italic leading-relaxed">
                {evaluation.scopeForImprovement}
              </p>
            ) : (
              <p className="rounded-lg border border-dashed border-amber-200 bg-amber-50/30 px-3 py-2 text-sm text-muted-foreground italic">
                No scope for improvement added yet.
                {canEdit && (
                  <button
                    className="ml-1 text-amber-600 font-medium underline underline-offset-2 hover:text-amber-800"
                    onClick={() => setEditingScope(true)}
                  >
                    Add one
                  </button>
                )}
              </p>
            )}
          </div>

          {/* Divider */}
          <div className="border-t border-dashed border-gray-200" />

          {/* Trainer's Remark */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <UserCheck className="h-3.5 w-3.5 text-teal-500" />
              <p className="text-xs font-semibold text-teal-700">
                Trainer Remarks
              </p>
              {canEdit && !editingRemark && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 ml-auto text-teal-500 hover:text-teal-700 hover:bg-teal-50"
                  onClick={() => setEditingRemark(true)}
                >
                  <Pencil className="h-3 w-3" />
                </Button>
              )}
            </div>
            {editingRemark ? (
              <div className="space-y-2">
                <Textarea
                  value={remarkValue}
                  onChange={(e) => setRemarkValue(e.target.value)}
                  placeholder="Enter trainer remark..."
                  className="min-h-[80px] text-sm border-teal-200 focus-visible:ring-teal-400"
                />
                <div className="flex gap-2 justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingRemark(false);
                      setRemarkValue(evaluation.trainerRemark ?? "");
                    }}
                    disabled={updateMutation.isPending}
                  >
                    <X className="h-3.5 w-3.5 mr-1" />
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleSaveRemark}
                    disabled={updateMutation.isPending}
                    className="bg-teal-500 hover:bg-teal-600 text-white"
                  >
                    {updateMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5 mr-1" />
                    )}
                    Save
                  </Button>
                </div>
              </div>
            ) : evaluation.trainerRemark ? (
              <div className="rounded-lg border border-teal-200 bg-teal-50/50 px-3 py-2.5">
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-500/10">
                    <MessageSquare className="h-2.5 w-2.5 text-teal-600" />
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-400">
                    Instructor / Advisor
                  </span>
                </div>
                <p className="text-sm italic leading-relaxed text-teal-900">
                  &ldquo;{evaluation.trainerRemark}&rdquo;
                </p>
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-teal-200 bg-teal-50/30 px-3 py-2 text-sm text-muted-foreground italic">
                No trainer remark added yet.
                {canEdit && (
                  <button
                    className="ml-1 text-teal-600 font-medium underline underline-offset-2 hover:text-teal-800"
                    onClick={() => setEditingRemark(true)}
                  >
                    Add one
                  </button>
                )}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Star Rating — 10 stars, 1 point each, so any score from 1 to 10 can be
// given. Used for both the technical score and communication skill.
// ---------------------------------------------------------------------------

const STAR_TONES = {
  blue: {
    label: "text-blue-500",
    chip: "bg-blue-100 text-blue-600",
    value: "text-blue-700",
    max: "text-blue-400",
    box: "bg-blue-50 border border-dashed border-blue-300",
    filled: "fill-blue-400 text-blue-400",
    half: "fill-blue-400/50 text-blue-400",
    empty: "text-blue-200 hover:text-blue-300",
    spinner: "text-blue-500",
    hint: "text-blue-500",
  },
  purple: {
    label: "text-purple-500",
    chip: "bg-purple-100 text-purple-600",
    value: "text-purple-600",
    max: "text-purple-400",
    box: "bg-purple-50 border border-dashed border-purple-300",
    filled: "fill-purple-400 text-purple-400",
    half: "fill-purple-400/50 text-purple-400",
    empty: "text-purple-200 hover:text-purple-300",
    spinner: "text-purple-500",
    hint: "text-purple-500",
  },
} as const;

function StarRating({
  label,
  value,
  canEdit,
  pending,
  onRate,
  tone,
}: {
  label: string;
  /** Out of 10 */
  value: number;
  canEdit: boolean;
  pending: boolean;
  onRate: (score: number) => void;
  tone: keyof typeof STAR_TONES;
}) {
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const t = STAR_TONES[tone];
  const filled = hoveredStar !== null ? hoveredStar + 1 : value;

  return (
    <div>
      <div className="flex items-center gap-1.5 mb-2">
        <p className={`text-[10px] font-bold uppercase tracking-wider ${t.label}`}>
          {label}
        </p>
        {canEdit && (
          <span className={`flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${t.chip}`}>
            <Pencil className="h-2.5 w-2.5" />
            Editable
          </span>
        )}
      </div>
      <div className="flex items-end gap-1.5">
        <span className={`text-2xl font-bold tabular-nums leading-none ${t.value}`}>
          {hoveredStar !== null ? hoveredStar + 1 : value}
        </span>
        <span className={`text-sm font-medium leading-none pb-0.5 ${t.max}`}>/ 10</span>
      </div>
      <div className={`mt-2 flex flex-wrap items-center gap-1 rounded-lg px-2 py-1.5 ${canEdit ? t.box : ""}`}>
        {pending && <Loader2 className={`h-3 w-3 animate-spin mr-1 ${t.spinner}`} />}
        {Array.from({ length: 10 }).map((_, i) => (
          <Star
            key={i}
            aria-label={canEdit ? `Rate ${i + 1} out of 10` : undefined}
            className={`h-5 w-5 transition-all ${
              i < Math.floor(filled)
                ? `${t.filled} drop-shadow-sm`
                : i < filled
                  ? t.half
                  : canEdit
                    ? t.empty
                    : "text-muted-foreground/20"
            } ${canEdit ? "cursor-pointer hover:scale-130 active:scale-95 transition-transform" : ""}`}
            onMouseEnter={() => canEdit && setHoveredStar(i)}
            onMouseLeave={() => canEdit && setHoveredStar(null)}
            onClick={() => {
              if (canEdit && !pending) onRate(i + 1);
            }}
          />
        ))}
      </div>
      {canEdit && (
        <p className={`mt-1 text-[10px] italic ${t.hint}`}>↑ Click stars to rate</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Test Score Row — MetricBar with admin-only reset control
// ---------------------------------------------------------------------------

function TestScoreRow({
  testScore,
  studentId,
  canReset,
}: {
  testScore: TestScore;
  studentId: string;
  canReset: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const resetMutation = useMutation({
    mutationFn: () => adminService.resetTestAttempt(testScore.testId, studentId),
    onSuccess: () => {
      toast.success(`Reset "${testScore.testName}" — student can reattempt`);
      queryClient.invalidateQueries({
        queryKey: ["admin", "student-profile", studentId],
      });
      setOpen(false);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const pct = testScore.totalMarks > 0
    ? Math.min((testScore.score / testScore.totalMarks) * 100, 100)
    : 0;

  return (
    <div className="flex items-center gap-3 py-2">
      <span className="text-sm shrink-0 flex items-center gap-1.5">
        {testScore.testName}
        {testScore.attemptCount > 1 && (
          <span
            className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[9px] font-semibold text-blue-600"
            title={`${testScore.attemptCount} attempts — showing latest`}
          >
            {testScore.attemptCount} attempts
          </span>
        )}
      </span>
      <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
        <div className="h-1.5 max-w-[50%] flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-400 to-blue-600 transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-xs font-semibold tabular-nums text-right whitespace-nowrap">
          {testScore.score}/{testScore.totalMarks}
        </span>
        {canReset && (
          <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7 shrink-0 border-blue-300 bg-white text-blue-600 hover:bg-blue-50 hover:text-blue-800 hover:border-blue-400"
                title="Reset test — allow student to reattempt"
                disabled={resetMutation.isPending}
              >
                {resetMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reset this test?</AlertDialogTitle>
                <AlertDialogDescription>
                  Reset <span className="font-semibold text-foreground">{testScore.testName}</span>
                  {" "}so the student can attempt it again. The current score
                  ({testScore.score}/{testScore.totalMarks}) will be archived
                  and the latest attempt will be used for scoring.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={resetMutation.isPending}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    resetMutation.mutate();
                  }}
                  disabled={resetMutation.isPending}
                >
                  {resetMutation.isPending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                      Resetting...
                    </>
                  ) : (
                    "Yes, Reset"
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Metric Progress Bar
// ---------------------------------------------------------------------------

function MetricBar({
  label,
  value,
  max,
  suffix = "",
  color = "bg-primary",
}: {
  label: string;
  value: number;
  max: number;
  suffix?: string;
  color?: string;
}) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm shrink-0">{label}</span>
      <div className="flex items-center gap-2 flex-1 max-w-[55%]">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full rounded-full ${color} transition-all duration-500`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-xs font-semibold tabular-nums text-right whitespace-nowrap">
          {suffix ? `${value}${suffix}` : `${value}/${max}`}
        </span>
      </div>
    </div>
  );
}
