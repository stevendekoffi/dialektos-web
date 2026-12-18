"use client";

import * as React from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { PauseCircle } from "lucide-react";
import { toast } from "sonner";
import { pauseLearnerAction } from "@/app/(staff)/learners/actions";
import { Button } from "@/components/ui/button";
import { AppDateInput } from "@/components/ui/date-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { LearnerOverview } from "@/lib/data/types";
import { formatFcfa } from "@/lib/domain/payment-methods";
import {
  addDaysToIso,
  formatAppDate,
} from "@/lib/domain/renewal";
import { cn } from "@/lib/utils";

const PAUSE_PRESETS = [7, 14, 30] as const;

export interface PauseLearnerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learner: LearnerOverview | null;
}

export function PauseLearnerDialog({
  open,
  onOpenChange,
  learner,
}: PauseLearnerDialogProps) {
  const [pausedAt, setPausedAt] = React.useState<string>("");
  const [preset, setPreset] = React.useState<number | "custom" | null>(null);
  const [customDays, setCustomDays] = React.useState<string>("");
  const [pauseUntil, setPauseUntil] = React.useState<string>("");
  const [note, setNote] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const dialogKey = open && learner ? learner.id : "closed";
  const [prevKey, setPrevKey] = React.useState("closed");

  if (dialogKey !== prevKey) {
    setPrevKey(dialogKey);
    if (open && learner) {
      const start = learner.pausedAt || "";
      const days = learner.pauseDays ?? null;
      setPausedAt(start);
      if (days !== null) {
        if (PAUSE_PRESETS.includes(days as 7 | 14 | 30)) {
          setPreset(days);
        } else {
          setPreset("custom");
        }
        setCustomDays(String(days));
      } else {
        setPreset(null);
        setCustomDays("");
      }
      setPauseUntil(
        learner.pauseUntil ||
          (start && days !== null ? addDaysToIso(start, days) : "")
      );
      setNote("");
      setError(null);
    }
  }

  if (!learner) return null;

  const parsedDays =
    preset === "custom"
      ? Number.parseInt(customDays, 10)
      : preset !== null
        ? preset
        : Number.NaN;
  const validDays =
    Number.isFinite(parsedDays) && parsedDays >= 1 && parsedDays <= 730
      ? parsedDays
      : null;

  const isValidPausedAt = /^\d{4}-\d{2}-\d{2}$/.test(pausedAt);
  const rawFrozenSubDays =
    learner.status === "paused" &&
    learner.frozenDaysLeft !== undefined &&
    learner.frozenDaysLeft !== null
      ? learner.frozenDaysLeft
      : isValidPausedAt && /^\d{4}-\d{2}-\d{2}$/.test(learner.renewalDate)
        ? differenceInCalendarDays(
            parseISO(learner.renewalDate),
            parseISO(pausedAt)
          )
        : learner.daysLeft;
  const frozenSubDays = Math.max(0, rawFrozenSubDays);

  const hasPendingCompletion =
    learner.pendingCompletionFcfa > 0 && Boolean(learner.pendingCompletionDueDate);
  const rawFrozen2ndDays =
    learner.status === "paused" &&
    learner.frozenSecondPaymentDaysLeft !== undefined &&
    learner.frozenSecondPaymentDaysLeft !== null
      ? learner.frozenSecondPaymentDaysLeft
      : hasPendingCompletion &&
          isValidPausedAt &&
          learner.pendingCompletionDueDate
        ? differenceInCalendarDays(
            parseISO(learner.pendingCompletionDueDate),
            parseISO(pausedAt)
          )
        : null;
  const frozen2ndDays =
    rawFrozen2ndDays !== null ? Math.max(0, rawFrozen2ndDays) : null;

  const handlePausedAtChange = (nextStart: string) => {
    setPausedAt(nextStart);
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextStart) && validDays) {
      setPauseUntil(addDaysToIso(nextStart, validDays));
    }
  };

  const handleSelectPreset = (nextPreset: number | "custom") => {
    setPreset(nextPreset);
    if (nextPreset !== "custom") {
      setCustomDays(String(nextPreset));
      if (isValidPausedAt) {
        setPauseUntil(addDaysToIso(pausedAt, nextPreset));
      }
    }
  };

  const handleCustomDaysChange = (raw: string) => {
    setCustomDays(raw);
    const num = Number.parseInt(raw, 10);
    if (Number.isFinite(num) && num >= 1 && num <= 730 && isValidPausedAt) {
      setPauseUntil(addDaysToIso(pausedAt, num));
    }
  };

  const handlePauseUntilChange = (nextReturn: string) => {
    setPauseUntil(nextReturn);
    if (isValidPausedAt && /^\d{4}-\d{2}-\d{2}$/.test(nextReturn)) {
      const diff = differenceInCalendarDays(
        parseISO(nextReturn),
        parseISO(pausedAt)
      );
      if (diff >= 1 && diff <= 730) {
        setCustomDays(String(diff));
        if (PAUSE_PRESETS.includes(diff as 7 | 14 | 30)) {
          setPreset(diff);
        } else {
          setPreset("custom");
        }
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPausedAt) {
      setError("Please enter a valid pause start date.");
      return;
    }
    if (preset === null && !/^\d{4}-\d{2}-\d{2}$/.test(pauseUntil)) {
      setError("Please choose a pause duration or expected return date.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pauseUntil) || pauseUntil <= pausedAt) {
      setError("Expected return date must be after pause start date.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await pauseLearnerAction({
        id: learner.id,
        pausedAt,
        pauseDays: validDays ?? undefined,
        pauseUntil,
        note,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(
        `${learner.fullName} paused until ${formatAppDate(pauseUntil)}`
      );
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Pause learner</DialogTitle>
          <DialogDescription>
            Freeze remaining subscription days for{" "}
            <span className="font-medium text-slate-800">
              {learner.fullName}
            </span>{" "}
            and track their scheduled return date.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="pause-start-date"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Pause start date
            </label>
            <AppDateInput
              id="pause-start-date"
              value={pausedAt}
              onChange={handlePausedAtChange}
              required
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700">
              Pause duration (days)
            </span>
            <div className="grid grid-cols-4 gap-2">
              {PAUSE_PRESETS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => handleSelectPreset(days)}
                  className={cn(
                    "h-9 rounded-lg border text-xs font-medium transition-colors",
                    preset === days
                      ? "border-brand bg-brand text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  {days}d
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleSelectPreset("custom")}
                className={cn(
                  "h-9 rounded-lg border text-xs font-medium transition-colors",
                  preset === "custom"
                    ? "border-brand bg-brand text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                )}
              >
                Custom
              </button>
            </div>

            {preset === "custom" ? (
              <div className="mt-2.5">
                <label
                  htmlFor="pause-custom-days"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Number of pause days
                </label>
                <Input
                  id="pause-custom-days"
                  type="number"
                  min={1}
                  max={730}
                  value={customDays}
                  onChange={(e) => handleCustomDaysChange(e.target.value)}
                  placeholder="e.g. 21"
                />
              </div>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="pause-until-date"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Expected return date
            </label>
            <AppDateInput
              id="pause-until-date"
              value={pauseUntil}
              onChange={handlePauseUntilChange}
              required
            />
          </div>

          <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
            <div className="flex items-center justify-between gap-2">
              <span className="text-amber-800">Subscription days kept:</span>
              <span className="font-mono font-semibold">
                {frozenSubDays > 0
                  ? `${frozenSubDays} ${frozenSubDays === 1 ? "day" : "days"} frozen`
                  : "0 days (renewal due on return)"}
              </span>
            </div>
            {hasPendingCompletion && frozen2ndDays !== null ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-amber-800">
                  2nd installment ({formatFcfa(learner.pendingCompletionFcfa)}):
                </span>
                <span className="font-mono font-semibold">
                  {frozen2ndDays}d frozen (shifts on return)
                </span>
              </div>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="pause-note"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Pause reason / note (optional)
            </label>
            <Input
              id="pause-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Business trip, exam period..."
            />
          </div>

          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              <PauseCircle className="h-4 w-4" aria-hidden="true" />
              {isPending ? "Pausing..." : "Confirm pause"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
