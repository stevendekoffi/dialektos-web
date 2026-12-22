"use client";

import * as React from "react";
import Link from "next/link";
import { Calendar, GraduationCap, Pencil } from "lucide-react";
import { LevelBadge } from "@/components/learners/level-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { LiveSessionAttendance } from "@/lib/data/types";
import { formatAppDate } from "@/lib/domain/renewal";
import { ATTENDANCE_STATUS_LABELS } from "@/lib/validation/attendance";

export interface AttendanceDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: LiveSessionAttendance | null;
  canWrite: boolean;
  onEdit: (session: LiveSessionAttendance) => void;
}

export function AttendanceDetailDialog({
  open,
  onOpenChange,
  session,
  canWrite,
  onEdit,
}: AttendanceDetailDialogProps) {
  if (!session) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>
              {session.classLabel || `${session.cefrLevel} Live Session`}
            </DialogTitle>
            <LevelBadge level={session.cefrLevel} />
          </div>
          <DialogDescription>
            Full attendance sheet recorded for{" "}
            <span className="font-mono font-medium text-slate-700">
              {formatAppDate(session.sessionDate)}
            </span>
            .
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-2">
            <div className="flex items-center gap-2 text-slate-600">
              <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>Date:</span>
              <span className="font-mono font-semibold text-slate-900">
                {formatAppDate(session.sessionDate)}
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <GraduationCap
                className="h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <span>Owner:</span>
              <span className="font-medium text-slate-900">
                {session.teacherName}
              </span>
            </div>
            {session.topic ? (
              <div className="text-slate-600 sm:col-span-2">
                <span className="font-medium text-slate-700">Topic: </span>
                <span>{session.topic}</span>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">
              {session.presentCount} Present
            </Badge>
            <Badge variant="danger">
              {session.absentCount} Absent
            </Badge>
            <Badge variant="warning">
              {session.excusedCount} Excused
            </Badge>
            <span className="ml-auto text-xs text-slate-500">
              {session.entries.length} learners total
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Learner
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {session.entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-800">
                      <Link
                        href={`/learners/${entry.learnerId}`}
                        className="hover:text-brand hover:underline"
                      >
                        {entry.learnerName}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Badge
                        variant={
                          entry.status === "present"
                            ? "success"
                            : entry.status === "absent"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {ATTENDANCE_STATUS_LABELS[entry.status]}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter className="mt-5">
          {canWrite ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                onOpenChange(false);
                onEdit(session);
              }}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit attendance
            </Button>
          ) : null}
          <Button
            type="button"
            variant="primary"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
