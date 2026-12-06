import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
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
import { adminService } from "@/services/admin.service";
import { getErrorMessage } from "@/services/api";
import {
  RECRUITER_HIDDEN_REASONS,
  RECRUITER_HIDDEN_REASON_LABELS,
  getHrPortalStatus,
  type HrPortalRow,
} from "@/constants/recruiter-visibility";
import type { RecruiterHiddenReason } from "@/types/admin.types";

/**
 * Include / exclude students on the HR (recruiter) portal. Excluded students
 * disappear from recruiters' Candidates and shortlists and their CV and
 * profile can't be opened; including them again brings it all back.
 */
export function useHrPortalMutation(onDone?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      studentIds,
      reason,
    }: {
      studentIds: string[];
      reason: RecruiterHiddenReason | null;
    }) =>
      // A student with two courses has two rows; send each id once
      adminService.setRecruiterVisibility([...new Set(studentIds)], reason),
    onSuccess: (_, { reason }) => {
      // Candidate Report and Placement Report both show this
      queryClient.invalidateQueries({ queryKey: ["admin", "reports"] });
      toast.success(
        reason ? "Excluded from HR portal" : "Included in HR portal",
      );
      onDone?.();
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
}

/** Asks why before excluding; `studentIds = null` keeps it closed. */
export function ExcludeFromHrPortalDialog({
  studentIds,
  onClose,
  onExcluded,
}: {
  studentIds: string[] | null;
  onClose: () => void;
  onExcluded?: () => void;
}) {
  const [reason, setReason] = useState<RecruiterHiddenReason | "">("");
  const mutation = useHrPortalMutation(() => {
    setReason("");
    onClose();
    onExcluded?.();
  });
  const count = studentIds ? new Set(studentIds).size : 0;

  return (
    <Dialog
      open={studentIds !== null}
      onOpenChange={(open) => {
        if (!open) {
          setReason("");
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Exclude {count > 1 ? `${count} students` : "student"} from HR portal
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Recruiters will no longer see them in Candidates or their
            shortlists, or be able to download their CV. You can include them
            again at any time.
          </p>
          <div className="space-y-1">
            <Label>Reason</Label>
            <Select
              value={reason}
              onValueChange={(v) => setReason(v as RecruiterHiddenReason)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a reason" />
              </SelectTrigger>
              <SelectContent>
                {RECRUITER_HIDDEN_REASONS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              className="bg-red-600 text-white hover:bg-red-700"
              disabled={!reason}
              loading={mutation.isPending}
              onClick={() =>
                studentIds &&
                reason &&
                mutation.mutate({ studentIds, reason })
              }
            >
              {mutation.isPending ? "Excluding..." : "Exclude"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Per-row "Include in HR portal / Exclude" field. Choosing Exclude asks for a
 * reason first; choosing Include puts the student straight back.
 */
export function HrPortalSelect({
  row,
  studentId,
}: {
  row: HrPortalRow;
  studentId: string;
}) {
  const [excludeIds, setExcludeIds] = useState<string[] | null>(null);
  const mutation = useHrPortalMutation();
  const status = getHrPortalStatus(row);
  const excluded = status.kind === "EXCLUDED";

  const since = row.recruiterHiddenAt
    ? ` since ${new Date(row.recruiterHiddenAt).toLocaleDateString("en-IN")}`
    : "";
  const title = excluded
    ? `Excluded: ${RECRUITER_HIDDEN_REASON_LABELS[status.reason] ?? status.reason}${since}`
    : status.kind === "NOT_APPROVED"
      ? "Recruiters can't see this student until their login is approved"
      : "Recruiters can see this student";

  return (
    <div className="w-fit space-y-0.5" title={title}>
      <Select
        value={excluded ? "EXCLUDED" : "INCLUDED"}
        disabled={mutation.isPending}
        onValueChange={(v) => {
          if (v === "EXCLUDED") setExcludeIds([studentId]);
          else mutation.mutate({ studentIds: [studentId], reason: null });
        }}
      >
        <SelectTrigger
          size="sm"
          className={`h-7 text-xs ${
            excluded
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-green-200 bg-green-50 text-green-700"
          }`}
        >
          {/* Short label in the box keeps the column narrow; the menu says it in full */}
          <SelectValue>{excluded ? "Exclude" : "Include"}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="INCLUDED">Include in HR portal</SelectItem>
          <SelectItem value="EXCLUDED">Exclude</SelectItem>
        </SelectContent>
      </Select>
      {excluded && (
        <p className="text-[10px] text-red-600">
          {RECRUITER_HIDDEN_REASON_LABELS[status.reason] ?? status.reason}
        </p>
      )}
      {status.kind === "NOT_APPROVED" && (
        <p className="text-[10px] text-muted-foreground">Login not approved</p>
      )}
      <ExcludeFromHrPortalDialog
        studentIds={excludeIds}
        onClose={() => setExcludeIds(null)}
      />
    </div>
  );
}
