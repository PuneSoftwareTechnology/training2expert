import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Trash2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";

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

import { superAdminService } from "@/services/super-admin.service";
import { getErrorMessage } from "@/services/api";
import { formatDate } from "@/utils/format";
import { ASSIGNEES_QUERY_KEY } from "@/constants/assignees";
import { ROLE_LABELS } from "@/constants/roles";
import type { Assignee } from "@/types/super-admin.types";

const QUERY_KEY = ["super-admin", "assignees"];

/**
 * The staff accounts (Access Management users) offered in the Enquiry sheet's
 * Assigned To dropdown. Super admins add and remove people here; everyone on
 * the admin portal picks from the list.
 */
export default function AssigneesPage() {
  const queryClient = useQueryClient();
  const [newUserId, setNewUserId] = useState("");
  const [searchText, setSearchText] = useState("");
  const [removing, setRemoving] = useState<Assignee | null>(null);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: superAdminService.getAssignees,
  });

  const { data: candidates, isLoading: candidatesLoading } = useQuery({
    queryKey: [...QUERY_KEY, "candidates"],
    queryFn: superAdminService.getAssigneeCandidates,
  });

  const syncDropdowns = () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ASSIGNEES_QUERY_KEY });
  };

  const createMutation = useMutation({
    mutationFn: superAdminService.createAssignee,
    onSuccess: (row) => {
      syncDropdowns();
      setNewUserId("");
      toast.success(`${row.name} added`);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: superAdminService.deleteAssignee,
    onSuccess: (row) => {
      syncDropdowns();
      setRemoving(null);
      toast.success(`${row.name} removed`);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const filtered = useMemo(() => {
    const items = data ?? [];
    const term = searchText.trim().toLowerCase();
    return term
      ? items.filter((a) =>
          [a.name, a.email].some((v) => v?.toLowerCase().includes(term)),
        )
      : items;
  }, [data, searchText]);

  const columns: ColumnDef<Assignee>[] = [
    {
      id: "sno",
      header: "S.No",
      cell: ({ row }) => (
        <span className="font-medium text-center">{row.index + 1}</span>
      ),
      enableSorting: false,
    },
    {
      accessorKey: "name",
      header: ({ column }) => <SortableHeader column={column} title="Name" />,
      cell: ({ getValue }) => (
        <span className="font-medium">{getValue<string>()}</span>
      ),
    },
    { accessorKey: "email", header: "Email" },
    {
      accessorKey: "role",
      header: "Role",
      cell: ({ getValue }) => {
        const v = getValue<string>();
        return <Badge variant="outline">{ROLE_LABELS[v] ?? v}</Badge>;
      },
    },
    {
      accessorKey: "enquiry_count",
      header: ({ column }) => (
        <SortableHeader column={column} title="Enquiries assigned" />
      ),
    },
    {
      accessorKey: "created_at",
      header: ({ column }) => <SortableHeader column={column} title="Added" />,
      cell: ({ getValue }) => {
        const v = getValue<string>();
        return v ? formatDate(v) : "-";
      },
    },
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-red-500 hover:bg-red-50 hover:text-red-600"
          onClick={() => setRemoving(row.original)}
          title="Remove from list"
          aria-label={`Remove ${row.original.name}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  if (isError) return <QueryError error={error} onRetry={refetch} />;

  return (
    <PageTransition>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 p-2.5 shadow-md shadow-sky-200/50">
              <UserCheck className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">Assignee</h2>
              <p className="text-sm text-muted-foreground">
                Staff who can be picked in the Assigned To dropdown on the
                Enquiry sheet
              </p>
            </div>
          </div>
          <FilterActions onRefresh={() => refetch()} isFetching={isFetching} />
        </div>

        {/* Add + search */}
        <Card className="border-sky-200/60 bg-gradient-to-r from-sky-100 to-indigo-200">
          <CardContent className="pb-3">
            <div className="flex flex-wrap items-end gap-4">
              <span className="pb-1.5 text-sm font-semibold mr-10 whitespace-nowrap">
                Total: {filtered.length} people
              </span>
              <div className="flex items-end gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Add staff member</Label>
                  <Select value={newUserId} onValueChange={setNewUserId}>
                    <SelectTrigger className="w-64" aria-label="Staff member">
                      <SelectValue
                        placeholder={
                          candidatesLoading
                            ? "Loading..."
                            : candidates?.length
                              ? "Choose from Access Management"
                              : "Everyone is already added"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {(candidates ?? []).map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} · {ROLE_LABELS[c.role] ?? c.role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  onClick={() => newUserId && createMutation.mutate(newUserId)}
                  loading={createMutation.isPending}
                  disabled={!newUserId}
                  className="bg-gradient-to-r from-sky-500 to-indigo-600 text-white hover:from-sky-600 hover:to-indigo-700"
                >
                  <Plus className="mr-1" /> Add
                </Button>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Search</Label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search name or email..."
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    className="w-56 pl-8"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        {isLoading ? (
          <TableSkeleton rows={6} columns={7} />
        ) : (
          <Card className="border-sky-200/60 overflow-hidden">
            <CardContent className="p-0">
              <DataTable
                columns={columns}
                data={filtered}
                pageSize={50}
                resetPageKey={searchText}
                emptyMessage="No one yet. Add staff from the picker above."
                headerClassName="bg-gradient-to-r from-sky-500 to-indigo-600"
              />
            </CardContent>
          </Card>
        )}

        {/* Remove confirmation */}
        <AlertDialog
          open={!!removing}
          onOpenChange={(open) => !open && setRemoving(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                {removing?.name} will no longer be offered in the Assigned To
                dropdown. Their account in Access Management is not affected.
                {removing?.enquiry_count
                  ? ` The ${removing.enquiry_count} enquir${
                      removing.enquiry_count === 1 ? "y" : "ies"
                    } already assigned to them stay assigned.`
                  : ""}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => removing && deleteMutation.mutate(removing.id)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? "Removing..." : "Remove"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </PageTransition>
  );
}
