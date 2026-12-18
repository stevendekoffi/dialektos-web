"use client";

import * as React from "react";
import Link from "next/link";
import {
  BellRing,
  Eye,
  Mail,
  MoreHorizontal,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
  onSendCustomEmail: (learner: LearnerOverview) => void;
}

export function RowActions({
  learner,
  onSendCustomEmail,
}: RowActionsProps) {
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

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${learner.fullName}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem asChild>
          <Link href={`/learners/${learner.id}`}>
            <Eye className="h-4 w-4 text-slate-400" aria-hidden="true" />
            View profile
          </Link>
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
