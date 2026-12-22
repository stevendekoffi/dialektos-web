"use client";

import * as React from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { normalizeSessionTimeTo24h } from "@/lib/domain/classes";
import { cn } from "@/lib/utils";

const HOUR_OPTIONS = [
  6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23,
].map((h24) => {
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return {
    value: String(h24).padStart(2, "0"),
    label: `${h12} ${meridiem}`,
  };
});

const MINUTE_OPTIONS = [
  "00",
  "05",
  "10",
  "15",
  "20",
  "25",
  "30",
  "35",
  "40",
  "45",
  "50",
  "55",
];

export interface TimeAmPmSelectProps {
  id?: string;
  value: string;
  onValueChange: (next24h: string) => void;
  className?: string;
}

export function TimeAmPmSelect({
  id,
  value,
  onValueChange,
  className,
}: TimeAmPmSelectProps) {
  const canonical = normalizeSessionTimeTo24h(value);
  const [selectedHour, selectedMinute] = canonical
    ? canonical.split(":")
    : ["", ""];

  const handleHourChange = (nextHour: string) => {
    if (nextHour === "none") {
      onValueChange("");
      return;
    }
    const min = selectedMinute || "00";
    onValueChange(`${nextHour}:${min}`);
  };

  const handleMinuteChange = (nextMinute: string) => {
    if (!selectedHour) return;
    onValueChange(`${selectedHour}:${nextMinute}`);
  };

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Select value={selectedHour || "none"} onValueChange={handleHourChange}>
        <SelectTrigger
          id={id}
          aria-label="Hour (AM/PM)"
          className="h-9 min-w-[96px] px-2.5 text-xs"
        >
          <SelectValue placeholder="Hour..." />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">No time</SelectItem>
          {HOUR_OPTIONS.map((h) => (
            <SelectItem key={h.value} value={h.value}>
              {h.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <span className="text-xs font-semibold text-slate-400">:</span>

      <Select
        value={selectedMinute || "00"}
        onValueChange={handleMinuteChange}
        disabled={!selectedHour}
      >
        <SelectTrigger
          aria-label="Minute"
          className="h-9 w-[84px] px-2.5 font-mono text-xs"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MINUTE_OPTIONS.map((m) => (
            <SelectItem key={m} value={m}>
              :{m}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
