"use client";

import * as React from "react";
import { ExternalLink, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import {
  buildCustomEmailDraft,
  buildGmailComposeUrl,
  buildMailtoUrl,
  buildPauseReturnReminderDraft,
  buildPaymentReminderDraft,
} from "@/lib/email/learner-mail";

export interface SendEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learner: LearnerOverview | null;
}

export function SendEmailDialog({
  open,
  onOpenChange,
  learner,
}: SendEmailDialogProps) {
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const dialogKey = open && learner ? learner.id : "closed";
  const [prevDialogKey, setPrevDialogKey] = React.useState("closed");

  if (dialogKey !== prevDialogKey) {
    setPrevDialogKey(dialogKey);
    if (open && learner) {
      const draft = buildCustomEmailDraft(learner);
      setSubject(draft.subject);
      setBody(draft.body);
    }
  }

  if (!learner) return null;

  const currentDraft = {
    to: learner.email,
    subject,
    body,
  };

  const handleUseReminderTemplate = () => {
    const reminder = buildPaymentReminderDraft(learner);
    setSubject(reminder.subject);
    setBody(reminder.body);
  };

  const handleUsePauseTemplate = () => {
    const reminder = buildPauseReturnReminderDraft(learner);
    setSubject(reminder.subject);
    setBody(reminder.body);
  };

  const handleOpenMailApp = (e: React.FormEvent) => {
    e.preventDefault();
    const url = buildMailtoUrl(currentDraft);
    window.location.href = url;
    toast.success(`Opening email draft for ${learner.fullName}`);
    onOpenChange(false);
  };

  const handleOpenGmail = () => {
    const gmailUrl = buildGmailComposeUrl(currentDraft);
    window.open(gmailUrl, "_blank", "noopener,noreferrer");
    toast.success(`Opened Gmail draft for ${learner.fullName}`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Send custom email</DialogTitle>
          <DialogDescription>
            Compose an email to{" "}
            <span className="font-medium text-slate-700">
              {learner.fullName}
            </span>{" "}
            ({learner.email}).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleOpenMailApp} className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs">
            <span className="truncate text-slate-600">
              To: <span className="font-medium text-slate-900">{learner.email}</span>
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {learner.status === "paused" ? (
                <button
                  type="button"
                  onClick={handleUsePauseTemplate}
                  className="shrink-0 font-medium text-amber-700 hover:underline"
                >
                  Load pause return reminder
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleUseReminderTemplate}
                className="shrink-0 font-medium text-brand hover:underline"
              >
                Load payment reminder template
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="custom-email-subject"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Subject
            </label>
            <Input
              id="custom-email-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
            />
          </div>

          <div>
            <label
              htmlFor="custom-email-body"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Message
            </label>
            <textarea
              id="custom-email-body"
              rows={7}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-brand focus:outline-none"
            />
          </div>

          <DialogFooter className="flex-wrap">
            <Button
              variant="secondary"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handleOpenGmail}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open in Gmail
            </Button>
            <Button type="submit" variant="primary">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Open in Mail app
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
