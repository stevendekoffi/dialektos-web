"use client";

import * as React from "react";
import { Calendar } from "lucide-react";
import { formatAppDate } from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export function parseUserDateToIso(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let yearNum: number;
  let monthNum: number;
  let dayNum: number;

  const namedMatch = trimmed.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/);
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  const mdyMatch = trimmed.match(
    /^(\d{1,2})\s*[-/]\s*(\d{1,2})\s*[-/]\s*(\d{4})$/
  );

  if (namedMatch) {
    const mapped = MONTH_NAME_MAP[namedMatch[1].toLowerCase()];
    if (!mapped) return null;
    monthNum = mapped;
    dayNum = Number(namedMatch[2]);
    yearNum = Number(namedMatch[3]);
  } else if (isoMatch) {
    yearNum = Number(isoMatch[1]);
    monthNum = Number(isoMatch[2]);
    dayNum = Number(isoMatch[3]);
  } else if (mdyMatch) {
    monthNum = Number(mdyMatch[1]);
    dayNum = Number(mdyMatch[2]);
    yearNum = Number(mdyMatch[3]);
  } else {
    return null;
  }

  if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) {
    return null;
  }
  if (yearNum < 1900 || yearNum > 2100) return null;

  const probe = new Date(Date.UTC(yearNum, monthNum - 1, dayNum));
  if (
    probe.getUTCFullYear() !== yearNum ||
    probe.getUTCMonth() !== monthNum - 1 ||
    probe.getUTCDate() !== dayNum
  ) {
    return null;
  }

  return `${String(yearNum).padStart(4, "0")}-${String(monthNum).padStart(
    2,
    "0"
  )}-${String(dayNum).padStart(2, "0")}`;
}

export interface AppDateInputProps {
  id?: string;
  name?: string;
  value?: string | null;
  onChange: (isoDate: string) => void;
  onBlur?: () => void;
  readOnly?: boolean;
  disabled?: boolean;
  required?: boolean;
  "aria-label"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  className?: string;
}

export function AppDateInput({
  id,
  name,
  value,
  onChange,
  onBlur,
  readOnly,
  disabled,
  required,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  className,
}: AppDateInputProps) {
  const safeIso = value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : "";
  const formatted = safeIso ? formatAppDate(safeIso) : "";
  const [draft, setDraft] = React.useState(formatted);
  const [prevSafeIso, setPrevSafeIso] = React.useState(safeIso);
  const nativeRef = React.useRef<HTMLInputElement>(null);

  if (safeIso !== prevSafeIso) {
    setPrevSafeIso(safeIso);
    setDraft(safeIso ? formatAppDate(safeIso) : "");
  }

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setDraft(next);
    const parsed = parseUserDateToIso(next);
    if (parsed) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    const parsed = parseUserDateToIso(draft);
    if (parsed) {
      setDraft(formatAppDate(parsed));
      if (parsed !== safeIso) {
        onChange(parsed);
      }
    } else {
      setDraft(safeIso ? formatAppDate(safeIso) : "");
    }
    onBlur?.();
  };

  const handleOpenPicker = () => {
    if (readOnly || disabled) return;
    const picker = nativeRef.current as
      | (HTMLInputElement & { showPicker?: () => void })
      | null;
    if (!picker) return;
    try {
      picker.showPicker?.();
    } catch {
      picker.focus();
      picker.click();
    }
  };

  return (
    <div className={cn("relative flex items-center", className)}>
      <input
        id={id}
        name={name}
        type="text"
        value={draft}
        onChange={handleTextChange}
        onBlur={handleBlur}
        readOnly={readOnly}
        disabled={disabled}
        required={required}
        placeholder="Dec 05, 2026"
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        className={cn(
          "flex h-9 w-full rounded-lg border border-slate-200 bg-white pl-3 pr-9 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-brand focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400",
          readOnly && "bg-slate-50 text-slate-600"
        )}
      />

      {!readOnly && !disabled ? (
        <div className="absolute right-0 top-0 flex h-9 w-9 items-center justify-center">
          <input
            ref={nativeRef}
            type="date"
            tabIndex={-1}
            aria-hidden="true"
            value={safeIso}
            onChange={(e) => {
              const iso = e.target.value;
              if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
                setDraft(formatAppDate(iso));
                onChange(iso);
              }
            }}
            onClick={handleOpenPicker}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
          <Calendar
            className="pointer-events-none h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
        </div>
      ) : (
        <span className="pointer-events-none absolute right-2.5 flex items-center">
          <Calendar className="h-4 w-4 text-slate-300" aria-hidden="true" />
        </span>
      )}
    </div>
  );
}
