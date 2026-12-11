"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PAGE_SIZES, type PageSize } from "@/lib/validation/filters";

export interface PaginationProps {
  page: number;
  size: PageSize;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onSizeChange: (size: PageSize) => void;
}

export function Pagination({
  page,
  size,
  total,
  totalPages,
  onPageChange,
  onSizeChange,
}: PaginationProps) {
  const startLine = total === 0 ? 0 : (page - 1) * size + 1;
  const endLine = Math.min(page * size, total);

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <label htmlFor="lines-displayed-select" className="text-slate-500">
            Lines displayed
          </label>
          <Select
            value={String(size)}
            onValueChange={(val) => onSizeChange(Number(val) as PageSize)}
          >
            <SelectTrigger
              id="lines-displayed-select"
              aria-label="Lines displayed"
              className="h-8 w-[64px] px-2.5 text-xs font-medium text-slate-700"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((option) => (
                <SelectItem key={option} value={String(option)}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <span>
          Showing {startLine}–{endLine} of {total}{" "}
          {total === 1 ? "line" : "lines"} (Page {page} of {totalPages})
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="h-8 px-3 text-xs"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="h-8 px-3 text-xs"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
