"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  GraduationCap,
  UserPlus,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TeacherRowActions } from "@/components/teachers/teacher-row-actions";
import { TeacherStatusBadge } from "@/components/teachers/teacher-status-badge";
import { useUpdateSearchParams } from "@/hooks/use-update-search-params";
import type { PaginatedResult, Teacher } from "@/lib/data/types";
import { formatTeacherPhone } from "@/lib/domain/phone-codes";
import type { PageSize } from "@/lib/validation/filters";
import type {
  TeacherFilters,
  TeacherSortField,
} from "@/lib/validation/teacher";

export interface TeachersTableProps {
  result: PaginatedResult<Teacher>;
  filters: TeacherFilters;
  onEditTeacher: (teacher: Teacher) => void;
  onAddTeacher: () => void;
  onResetFilters: () => void;
}

const SORTABLE_COLUMNS: Array<{ field: TeacherSortField; label: string }> = [
  { field: "name", label: "Name" },
  { field: "email", label: "Email" },
  { field: "phone", label: "Phone" },
  { field: "status", label: "Status" },
];

export function TeachersTable({
  result,
  filters,
  onEditTeacher,
  onAddTeacher,
  onResetFilters,
}: TeachersTableProps) {
  const { updateParams } = useUpdateSearchParams();

  const hasActiveFilters = Boolean(
    filters.q || filters.level || filters.status !== "active"
  );

  const handleSort = (field: TeacherSortField) => {
    const nextDir =
      filters.sortField === field && filters.sortDir === "asc"
        ? "desc"
        : "asc";
    updateParams({ sort: `${field}.${nextDir}` });
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      {result.items.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="h-5 w-5" aria-hidden="true" />}
          title={
            hasActiveFilters
              ? "No teachers match your filters"
              : "No active teachers yet"
          }
          description={
            hasActiveFilters
              ? "Try adjusting your search query, class taught, or status filter."
              : "Add your first English teacher to start assigning learners."
          }
          action={
            hasActiveFilters ? (
              <Button variant="secondary" onClick={onResetFilters}>
                Clear all filters
              </Button>
            ) : (
              <Button variant="primary" onClick={onAddTeacher}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Add teacher
              </Button>
            )
          }
        />
      ) : (
        <>
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="teachers-table-caption"
            className="hidden overflow-x-auto md:block"
          >
            <Table className="min-w-[760px]">
              <caption id="teachers-table-caption" className="sr-only">
                Directory of Dialektos teachers
              </caption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {SORTABLE_COLUMNS.map((col) => {
                    const isSorted = filters.sortField === col.field;
                    const ariaSort = isSorted
                      ? filters.sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined;

                    return (
                      <TableHead
                        key={col.field}
                        aria-sort={ariaSort}
                        className="p-0"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort(col.field)}
                          className="flex h-11 w-full items-center gap-1.5 px-4 text-left text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
                        >
                          <span
                            className={
                              isSorted
                                ? "font-semibold text-slate-800"
                                : undefined
                            }
                          >
                            {col.label}
                          </span>
                          {isSorted ? (
                            filters.sortDir === "asc" ? (
                              <ArrowUp
                                className="h-3.5 w-3.5 text-slate-700"
                                aria-hidden="true"
                              />
                            ) : (
                              <ArrowDown
                                className="h-3.5 w-3.5 text-slate-700"
                                aria-hidden="true"
                              />
                            )
                          ) : (
                            <ChevronsUpDown
                              className="h-3.5 w-3.5 text-slate-400"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </TableHead>
                    );
                  })}
                  <TableHead className="w-[72px] text-center">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.map((teacher) => (
                  <TableRow key={teacher.id}>
                    <TableCell className="py-3.5">
                      <Link
                        href={`/teachers/${teacher.id}`}
                        className="group inline-flex items-center gap-3 rounded-md focus-visible:outline-brand"
                      >
                        <Avatar name={teacher.fullName} size="md" />
                        <span className="font-medium text-slate-900 group-hover:text-brand group-hover:underline">
                          {teacher.fullName}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="text-slate-500">
                      {teacher.email}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap">
                        <span className="inline-flex h-5 items-center justify-center rounded border border-slate-200 bg-slate-100 px-1.5 font-mono text-[11px] font-semibold text-slate-600">
                          {teacher.phoneCountryCode}
                        </span>
                        <span className="font-mono text-xs text-slate-700">
                          {teacher.phoneNumber}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <TeacherStatusBadge status={teacher.status} />
                    </TableCell>
                    <TableCell className="text-center">
                      <TeacherRowActions
                        teacher={teacher}
                        onEdit={onEditTeacher}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="divide-y divide-slate-100 md:hidden">
            {result.items.map((teacher) => (
              <article key={teacher.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/teachers/${teacher.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <Avatar name={teacher.fullName} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {teacher.fullName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {teacher.email}
                      </p>
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <TeacherStatusBadge status={teacher.status} />
                    <TeacherRowActions
                      teacher={teacher}
                      onEdit={onEditTeacher}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-100 bg-slate-50/75 p-2.5 text-xs">
                  <div>
                    <p className="text-[11px] text-slate-400">Phone</p>
                    <a
                      href={`tel:${teacher.phoneCountryCode}${teacher.phoneNumber.replace(/\s+/g, "")}`}
                      className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-xs font-medium text-slate-800 hover:text-brand"
                    >
                      {formatTeacherPhone(
                        teacher.phoneCountryCode,
                        teacher.phoneNumber
                      )}
                    </a>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">Classes</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {teacher.classesTaught.map((lvl) => (
                        <span
                          key={lvl}
                          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700"
                        >
                          {lvl}
                        </span>
                      ))}
                    </div>
                  </div>
                  {teacher.paymentMethods.length > 0 ? (
                    <div className="col-span-2">
                      <p className="text-[11px] text-slate-400">
                        Payment methods
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {teacher.paymentMethods.map((pm) => (
                          <span
                            key={pm.method}
                            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-700"
                          >
                            {pm.method}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      <Pagination
        page={result.page}
        size={result.size as PageSize}
        total={result.total}
        totalPages={result.totalPages}
        onPageChange={(nextPage) =>
          updateParams({ page: String(nextPage) }, { resetPage: false })
        }
        onSizeChange={(nextSize) => updateParams({ size: String(nextSize) })}
      />
    </div>
  );
}
