"use client";

import * as React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function LearnersError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-xl border border-rose-200 bg-white p-8 text-center shadow-card">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="text-base font-semibold text-slate-900">
        Unable to load learners
      </h1>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
        {error.message || "An unexpected error occurred while loading the learner directory."}
      </p>
      <div className="mt-4">
        <Button variant="secondary" onClick={reset}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Try again
        </Button>
      </div>
    </div>
  );
}
