import {
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type ColumnFiltersState,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowUpDown } from "lucide-react";
import { memo, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TablePagination } from "@/components/ui/table-pagination";
import { resolvePageSize, type PageSizeChoice } from "@/hooks/usePagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  searchKey?: string;
  searchValue?: string;
  /** Initial rows per page; the user can change it (incl. "All") from the footer */
  pageSize?: PageSizeChoice;
  emptyMessage?: string;
  headerClassName?: string;
  /**
   * Jump back to the first page whenever this value changes. Pass something
   * derived from the page's filters/search so a new filter never lands the
   * user on an empty page. Data refreshes (star, edit) keep the current page.
   */
  resetPageKey?: unknown;
  /** Smaller pagination footer (see TablePagination's compact). */
  compactPagination?: boolean;
  /**
   * Also show a compact page / rows bar above the table, so a long page
   * doesn't hide that there are more rows until you scroll to the bottom.
   */
  paginationOnTop?: boolean;
  /** Extra classes for the table (e.g. "text-xs" for dense reports). */
  tableClassName?: string;
  /** Let long header titles wrap onto two lines so wide tables fit the screen. */
  wrapHeaders?: boolean;
}

function DataTableInner<TData, TValue>({
  columns,
  data,
  searchKey,
  searchValue,
  pageSize = 10,
  emptyMessage = "No results found",
  headerClassName,
  resetPageKey,
  compactPagination = false,
  paginationOnTop = false,
  tableClassName,
  wrapHeaders = false,
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSizeChoice, setPageSizeChoice] = useState<PageSizeChoice>(pageSize);
  // "All" = one page holding every row (sized to the full data set)
  const effectivePageSize = resolvePageSize(pageSizeChoice, data.length);
  const pagination: PaginationState = { pageIndex, pageSize: effectivePageSize };

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnFilters, pagination },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onPaginationChange: (updater) => {
      const next = typeof updater === "function" ? updater(pagination) : updater;
      setPageIndex(next.pageIndex);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    // Don't jump to page 1 every time the data array changes (e.g. after
    // starring or editing a row); filters reset the page via resetPageKey.
    autoResetPageIndex: false,
  });

  // Reset to the first page when the caller's filters change
  useEffect(() => {
    setPageIndex(0);
  }, [resetPageKey]);

  // If rows were removed and the current page no longer exists, clamp to the last page
  const pageCount = Math.max(1, table.getPageCount());
  useEffect(() => {
    if (pageIndex > pageCount - 1) setPageIndex(pageCount - 1);
  }, [pageIndex, pageCount]);

  // Apply external search filter
  useEffect(() => {
    if (searchKey && searchValue !== undefined) {
      table.getColumn(searchKey)?.setFilterValue(searchValue || undefined);
    }
  }, [searchKey, searchValue, table]);

  const paginationProps = {
    page: pageIndex,
    pageCount,
    total: table.getFilteredRowModel().rows.length,
    canPrev: table.getCanPreviousPage(),
    canNext: table.getCanNextPage(),
    prev: () => table.previousPage(),
    next: () => table.nextPage(),
    pageSize: pageSizeChoice,
    setPageSize: (choice: PageSizeChoice) => {
      setPageSizeChoice(choice);
      setPageIndex(0);
    },
  };

  return (
    <div className={compactPagination ? "space-y-1" : "space-y-2"}>
      {paginationOnTop && (
        <TablePagination {...paginationProps} compact className="px-2 pt-1" />
      )}
      <Table className={tableClassName}>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow
              key={headerGroup.id}
              className={headerClassName ? `${headerClassName} border-0 hover:bg-transparent` : ""}
            >
              {headerGroup.headers.map((header) => (
                <TableHead
                  key={header.id}
                  className={[
                    headerClassName
                      ? wrapHeaders
                        ? "text-white font-semibold text-[11px] uppercase leading-tight whitespace-normal py-1.5"
                        : "text-white font-semibold text-xs uppercase tracking-wider"
                      : "",
                    !headerClassName && wrapHeaders ? "whitespace-normal leading-tight" : "",
                    (header.column.columnDef.meta as { className?: string })
                      ?.className ?? "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length ? (
            table.getRowModel().rows.map((row, idx) => (
              <TableRow key={row.id} className={idx % 2 === 1 ? "bg-muted/40" : ""}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={
                      (cell.column.columnDef.meta as { className?: string })
                        ?.className ?? ""
                    }
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="py-8 text-center text-muted-foreground"
              >
                {emptyMessage}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <TablePagination
        {...paginationProps}
        compact={compactPagination}
        className={compactPagination ? "px-2 py-1" : undefined}
      />
    </div>
  );
}

/**
 * Memoized: when the parent re-renders for unrelated reasons (opening a
 * dialog, typing in a form) and `columns`/`data` are referentially stable,
 * the whole table is skipped. Callers should memoize `columns`.
 */
export const DataTable = memo(DataTableInner) as typeof DataTableInner;

/**
 * "S.No" column: the row's position in the displayed (sorted, paged) list,
 * not the source array, so it still reads 1, 2, 3… after sorting by a column.
 */
export function serialNumberColumn<TData>(): ColumnDef<TData> {
  return {
    id: "sno",
    header: "S.No",
    enableSorting: false,
    cell: ({ row, table }) => {
      const { pageIndex, pageSize } = table.getState().pagination;
      return (
        <span className="text-muted-foreground">
          {pageIndex * pageSize + table.getRowModel().rows.indexOf(row) + 1}
        </span>
      );
    },
  };
}

// Helper to create a sortable header
export function SortableHeader({
  column,
  title,
  className,
}: {
  column: { toggleSorting: (desc?: boolean) => void; getIsSorted: () => false | "asc" | "desc" };
  title: React.ReactNode;
  /** Extra classes, e.g. to let a long title wrap onto two lines. */
  className?: string;
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn("-ml-3 h-8 hover:bg-white/20 hover:text-inherit", className)}
      onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
    >
      {title}
      <ArrowUpDown className="ml-1 h-3.5 w-3.5" />
    </Button>
  );
}
