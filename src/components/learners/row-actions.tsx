"use client";

import * as React from "react";
import Link from "next/link";
import {
  BellRing,
  CheckCircle2,
  Eye,
  Mail,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  PlayCircle,
  RefreshCw,
  Send,
  Trash2,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { deleteLearnerAction } from "@/app/(staff)/learners/actions";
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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { LearnerOverview } from "@/lib/data/types";
import {
  buildGmailComposeUrl,
  buildMailtoUrl,
  buildPauseReturnReminderDraft,
  buildPaymentReminderDraft,
} from "@/lib/email/learner-mail";

export interface RowActionsProps {
  learner: LearnerOverview;
  onEdit: (learner: LearnerOverview) => void;
  onRenew: (learner: LearnerOverview) => void;
  onRecordCompletion: (learner: LearnerOverview) => void;
  onPause: (learner: LearnerOverview) => void;
  onResume: (learner: LearnerOverview) => void;
  onChurn: (learner: LearnerOverview) => void;
  onSendCustomEmail: (learner: LearnerOverview) => void;
}

export function RowActions({
  learner,
  onEdit,
  onRenew,
  onRecordCompletion,
  onPause,
  onResume,
  onChurn,
  onSendCustomEmail,
}: RowActionsProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [isWorking, startTransition] = React.useTransition();

  const handleSendPaymentReminder = () => {
    const draft = buildPaymentReminderDraft(learner);
    const mailtoUrl = buildMailtoUrl(draft);
    const gmailUrl = buildGmailComposeUrl(draft);
    window.location.href = mailtoUrl;
    toast.success(`Payment reminder drafted for ${learner.fullName}`, {
      action: {
        label: "Open in Gmail",
        onClick: () => {
          window.open(gmailUrl, "_blank", "noopener,noreferrer");
        },
      },
    });
  };

  const handleSendPauseReturnReminder = () => {
    const draft = buildPauseReturnReminderDraft(learner);
    const mailtoUrl = buildMailtoUrl(draft);
    const gmailUrl = buildGmailComposeUrl(draft);
    window.location.href = mailtoUrl;
    toast.success(`Pause return reminder drafted for ${learner.fullName}`, {
      action: {
        label: "Open in Gmail",
        onClick: () => {
          window.open(gmailUrl, "_blank", "noopener,noreferrer");
        },
      },
    });
  };

  const handleDelete = () => {
    startTransition(async () => {
      const result = await deleteLearnerAction(learner.id);
      if (result.ok) {
        setConfirmDeleteOpen(false);
        toast.success(`${learner.fullName} removed from directory`);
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
            aria-label={`Actions for ${learner.fullName}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem asChild>
            <Link href={`/learners/${learner.id}`}>
              <Eye className="h-4 w-4 text-slate-400" aria-hidden="true" />
              View profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onEdit(learner)}>
            <Pencil className="h-4 w-4 text-slate-400" aria-hidden="true" />
            Edit learner
          </DropdownMenuItem>

          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Mail className="h-4 w-4 text-slate-400" aria-hidden="true" />
              Send mail
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {learner.status === "paused" ? (
                <DropdownMenuItem onSelect={handleSendPauseReturnReminder}>
                  <BellRing
                    className="h-4 w-4 text-amber-500"
                    aria-hidden="true"
                  />
                  Send pause return reminder
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onSelect={handleSendPaymentReminder}>
                <BellRing
                  className="h-4 w-4 text-rose-500"
                  aria-hidden="true"
                />
                Send payment reminder
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onSendCustomEmail(learner)}>
                <Send className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Send custom email
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuSeparator />

          {learner.status !== "active" ? (
            <DropdownMenuItem onSelect={() => onResume(learner)}>
              <PlayCircle
                className="h-4 w-4 text-emerald-500"
                aria-hidden="true"
              />
              {learner.status === "paused"
                ? "Resume from pause"
                : "Reactivate (return from churn)"}
            </DropdownMenuItem>
          ) : null}

          {learner.status !== "paused" ? (
            <DropdownMenuItem onSelect={() => onPause(learner)}>
              <PauseCircle
                className="h-4 w-4 text-amber-500"
                aria-hidden="true"
              />
              Pause learner
            </DropdownMenuItem>
          ) : null}

          {learner.status !== "churn" ? (
            <DropdownMenuItem onSelect={() => onChurn(learner)}>
              <UserX className="h-4 w-4 text-rose-500" aria-hidden="true" />
              Mark as churn
            </DropdownMenuItem>
          ) : null}

          {learner.pendingCompletionFcfa > 0 ? (
            <DropdownMenuItem onSelect={() => onRecordCompletion(learner)}>
              <CheckCircle2
                className="h-4 w-4 text-amber-500"
                aria-hidden="true"
              />
              Record completion
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuItem onSelect={() => onRenew(learner)}>
            <RefreshCw className="h-4 w-4 text-slate-400" aria-hidden="true" />
            Renew subscription
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            destructive
            onSelect={() => setConfirmDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete learner
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete learner?</DialogTitle>
            <DialogDescription>
              This will permanently remove{" "}
              <span className="font-medium text-slate-700">
                {learner.fullName}
              </span>{" "}
              ({learner.email}) and their subscription history from the
              directory.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={isWorking}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleDelete}
              disabled={isWorking}
            >
              {isWorking ? "Deleting..." : "Delete learner"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
