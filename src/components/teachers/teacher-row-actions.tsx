"use client";

import * as React from "react";
import Link from "next/link";
import {
  Eye,
  MoreHorizontal,
  Pencil,
  PlayCircle,
  Trash2,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import {
  changeTeacherStatusAction,
  deleteTeacherAction,
} from "@/app/(staff)/teachers/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Teacher } from "@/lib/data/types";
import type { TeacherStatus } from "@/lib/validation/teacher";

export interface TeacherRowActionsProps {
  teacher: Teacher;
  onEdit: (teacher: Teacher) => void;
}

export function TeacherRowActions({ teacher, onEdit }: TeacherRowActionsProps) {
  const [confirmRemoveOpen, setConfirmRemoveOpen] = React.useState(false);
  const [isWorking, startTransition] = React.useTransition();

  const handleStatusChange = (nextStatus: TeacherStatus, label: string) => {
    startTransition(async () => {
      const result = await changeTeacherStatusAction(teacher.id, nextStatus);
      if (result.ok) {
        toast.success(`${teacher.fullName} marked as ${label}`);
      } else {
        toast.error(result.error);
      }
    });
  };

  const handleRemove = () => {
    startTransition(async () => {
      const result = await deleteTeacherAction(teacher.id);
      if (result.ok) {
        setConfirmRemoveOpen(false);
        toast.success(`${teacher.fullName} removed from teachers`);
      } else {
        toast.error(result.error);
      }
    });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={isWorking}
            aria-label={`Actions for ${teacher.fullName}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem asChild>
            <Link href={`/teachers/${teacher.id}`}>
              <Eye className="h-4 w-4 text-slate-400" aria-hidden="true" />
              View profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onEdit(teacher)}>
            <Pencil className="h-4 w-4 text-slate-400" aria-hidden="true" />
            Edit teacher
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          {teacher.status !== "active" ? (
            <DropdownMenuItem
              onSelect={() => handleStatusChange("active", "Active")}
            >
              <PlayCircle
                className="h-4 w-4 text-emerald-500"
                aria-hidden="true"
              />
              Reactivate
            </DropdownMenuItem>
          ) : null}

          {teacher.status !== "churn" ? (
            <DropdownMenuItem
              onSelect={() => handleStatusChange("churn", "Churn")}
            >
              <UserX className="h-4 w-4 text-rose-500" aria-hidden="true" />
              Mark as churn
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuSeparator />

          <DropdownMenuItem
            destructive
            onSelect={() => setConfirmRemoveOpen(true)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Remove
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirmRemoveOpen} onOpenChange={setConfirmRemoveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove teacher?</DialogTitle>
            <DialogDescription>
              This will permanently remove{" "}
              <span className="font-medium text-slate-700">
                {teacher.fullName}
              </span>{" "}
              ({teacher.email}) and unassign them from any linked learners.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setConfirmRemoveOpen(false)}
              disabled={isWorking}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleRemove}
              disabled={isWorking}
            >
              {isWorking ? "Removing..." : "Remove teacher"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
