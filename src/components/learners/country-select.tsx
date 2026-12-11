"use client";

import * as React from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { COUNTRIES, getCountryName } from "@/lib/domain/countries";
import { cn } from "@/lib/utils";

export interface CountrySelectProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  includeAllOption?: boolean;
  allLabel?: string;
  placeholder?: string;
  className?: string;
}

export function CountrySelect({
  id,
  value,
  onValueChange,
  includeAllOption = false,
  allLabel = "All countries",
  placeholder = "Select country",
  className,
}: CountrySelectProps) {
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

  const filteredCountries = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [search]);

  const displayLabel =
    value === "all"
      ? allLabel
      : value
        ? `${getCountryName(value)} (${value})`
        : placeholder;

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!open) setSearch("");
          setOpen((prev) => !prev);
        }}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 text-left text-sm text-slate-700 transition-colors hover:border-slate-300 focus:border-brand focus:outline-none"
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-slate-400"
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="absolute left-0 z-50 mt-1.5 w-full min-w-[240px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-popover">
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                aria-label="Search country"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search country or code..."
                className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <ul
            role="listbox"
            aria-label="Countries"
            className="max-h-60 overflow-y-auto p-1"
          >
            {includeAllOption && !search.trim() ? (
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={value === "all"}
                  onClick={() => {
                    onValueChange("all");
                    setOpen(false);
                  }}
                  className={cn(
                    "relative flex w-full items-center rounded-md py-1.5 pl-8 pr-3 text-left text-sm text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                    value === "all" && "bg-slate-50 font-medium text-brand"
                  )}
                >
                  {value === "all" ? (
                    <Check
                      className="absolute left-2.5 h-3.5 w-3.5 text-brand"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>{allLabel}</span>
                </button>
              </li>
            ) : null}

            {filteredCountries.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-slate-400">
                No countries found
              </li>
            ) : (
              filteredCountries.map((country) => {
                const isSelected =
                  value.toUpperCase() === country.code.toUpperCase();
                return (
                  <li key={country.code}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onValueChange(country.code);
                        setOpen(false);
                      }}
                      className={cn(
                        "relative flex w-full items-center justify-between rounded-md py-1.5 pl-8 pr-3 text-left text-sm text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                        isSelected && "bg-slate-50 font-medium text-brand"
                      )}
                    >
                      {isSelected ? (
                        <Check
                          className="absolute left-2.5 h-3.5 w-3.5 text-brand"
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="truncate">{country.name}</span>
                      <span className="ml-2 shrink-0 font-mono text-[11px] text-slate-400">
                        {country.code}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
