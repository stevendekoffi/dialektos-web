"use client";

import * as React from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TeacherSearchOption {
  id: string;
  fullName: string;
  status?: string;
}

export interface TeacherSearchSelectProps {
  id?: string;
  value: string | null;
  onValueChange: (teacherId: string | null) => void;
  teachers: TeacherSearchOption[];
  placeholder?: string;
  emptyOptionLabel?: string;
  className?: string;
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function TeacherSearchSelect({
  id,
  value,
  onValueChange,
  teachers,
  placeholder = "Select teacher...",
  emptyOptionLabel = "Unassigned",
  className,
}: TeacherSearchSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const containerRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  React.useEffect(() => {
    if (open) {
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  }, [open]);

  const filteredTeachers = React.useMemo(() => {
    const q = normalizeSearch(search);
    if (!q) return teachers;
    return teachers.filter((t) => normalizeSearch(t.fullName).includes(q));
  }, [teachers, search]);

  const selectedTeacher = value
    ? teachers.find((t) => t.id === value) ?? null
    : null;

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 text-left text-xs font-medium text-slate-800 shadow-xs transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-brand"
      >
        <span
          className={cn(
            "truncate",
            !selectedTeacher && "font-normal text-slate-400"
          )}
        >
          {selectedTeacher ? selectedTeacher.fullName : placeholder}
        </span>
        <ChevronDown
          className="h-3.5 w-3.5 shrink-0 text-slate-400"
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-popover">
          <div className="border-b border-slate-100 p-1.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Type teacher name..."
                className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div
            role="listbox"
            className="max-h-48 overflow-y-auto p-1 text-xs"
          >
            <button
              type="button"
              role="option"
              aria-selected={!value}
              onClick={() => {
                onValueChange(null);
                setOpen(false);
                setSearch("");
              }}
              className={cn(
                "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left transition-colors",
                !value
                  ? "bg-brand/10 font-semibold text-brand"
                  : "text-slate-500 hover:bg-slate-100"
              )}
            >
              <span>{emptyOptionLabel}</span>
              {!value ? (
                <Check className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              ) : null}
            </button>

            {filteredTeachers.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-slate-400">
                No matching teacher found.
              </p>
            ) : (
              filteredTeachers.map((teacher) => {
                const isSelected = teacher.id === value;
                return (
                  <button
                    key={teacher.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onValueChange(teacher.id);
                      setOpen(false);
                      setSearch("");
                    }}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left transition-colors",
                      isSelected
                        ? "bg-brand/10 font-semibold text-brand"
                        : "text-slate-700 hover:bg-slate-100"
                    )}
                  >
                    <span className="truncate">{teacher.fullName}</span>
                    {isSelected ? (
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-brand"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
