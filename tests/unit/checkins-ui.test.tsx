import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LearnerDetailView } from "@/components/learners/learner-detail-view";
import { CheckinsWorkspace } from "@/components/operations/checkins-workspace";
import type { CheckinBoardData, LearnerDetail } from "@/lib/data/types";

const bulkMarkMock = vi.fn().mockResolvedValue({ ok: true, data: [] });

vi.mock("server-only", () => ({}));

vi.mock("@/app/(staff)/learners/actions", () => ({}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/operations/check-ins",
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/app/(staff)/operations/check-ins/actions", () => ({
  markCheckinAction: vi.fn().mockResolvedValue({ ok: true, data: {} }),
  bulkMarkCheckinsAction: (...args: unknown[]) => bulkMarkMock(...args),
  undoCheckinAction: vi.fn().mockResolvedValue({ ok: true, data: { id: "1" } }),
}));

describe("CheckinsWorkspace multi-select bulk check-in (Variante A)", () => {
  const sampleData: CheckinBoardData = {
    dueItems: [
      {
        learnerId: "lrn-1",
        learnerName: "Kouamé François",
        learnerEmail: "francois@example.com",
        englishLevel: "A1",
        planName: "Booster",
        classId: "cls-1",
        className: "A1A",
        teacherId: "t-1",
        teacherName: "Stanislas N'goran",
        subscriptionId: "sub-1",
        cycleStartDate: "2026-10-08",
        cyclePauseDays: 0,
        milestoneDay: 30,
        dueDate: "2026-11-07",
        daysUntilDue: -45,
        urgency: "overdue",
      },
      {
        learnerId: "lrn-2",
        learnerName: "Mariam Ouattara",
        learnerEmail: "mariam@example.com",
        englishLevel: "A2",
        planName: "Booster+",
        classId: "cls-2",
        className: "A2C",
        teacherId: "t-2",
        teacherName: "Gboko Fabrice",
        subscriptionId: "sub-2",
        cycleStartDate: "2026-10-09",
        cyclePauseDays: 0,
        milestoneDay: 30,
        dueDate: "2026-11-08",
        daysUntilDue: -44,
        urgency: "overdue",
      },
    ],
    completedItems: [],
    counts: {
      dueTotal: 2,
      milestone30: 2,
      milestone60: 0,
      milestone90Plus: 0,
      completedTotal: 0,
    },
  };

  it("allows selecting multiple learners, opening Variante A modal, and calling bulkMarkCheckinsAction", async () => {
    bulkMarkMock.mockClear();

    render(
      <CheckinsWorkspace
        data={sampleData}
        canWrite={true}
        canViewProfile={true}
        canViewProgressReport={true}
      />
    );

    fireEvent.click(screen.getByLabelText("Select all visible learners"));
    expect(screen.getByText("2 learners selected")).toBeInTheDocument();
    expect(screen.queryByText("To Contact")).toBeNull();
    expect(screen.getByRole("tab", { name: /Completed \(last 7d/i })).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Mark selected as checked/i })
    );
    expect(
      screen.getByText(/Mark 2 learners as checked/i)
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Shared note/i), {
      target: { value: "Batch check-in complete" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Confirm Check-ins/i }));

    await waitFor(() => {
      expect(bulkMarkMock).toHaveBeenCalledWith(
        expect.objectContaining({
          note: "Batch check-in complete",
          items: [
            expect.objectContaining({
              learnerId: "lrn-1",
              subscriptionId: "sub-1",
              milestoneDay: 30,
            }),
            expect.objectContaining({
              learnerId: "lrn-2",
              subscriptionId: "sub-2",
              milestoneDay: 30,
            }),
          ],
        })
      );
    });
  });
});

describe("LearnerDetailView collapsible cards & >8 scroll", () => {
  const manySubs = Array.from({ length: 10 }, (_, idx) => ({
    id: `sub-${idx + 1}`,
    learnerId: "lrn-1",
    planId: "plan-1",
    planName: "Booster",
    planSlug: "booster",
    amountFcfa: 75000,
    paymentMode: "full" as const,
    paidAmountFcfa: 75000,
    remainingAmountFcfa: 0,
    secondPaymentDueDate: null,
    isSettled: true,
    kind: idx === 0 ? ("enrollment" as const) : ("renewal" as const),
    billingDays: 30,
    startDate: "2026-01-01",
    renewalDate: "2026-01-31",
    status: "active" as const,
    createdAt: "2026-01-01T00:00:00Z",
  }));

  const baseLearner: LearnerDetail = {
    id: "lrn-1",
    profileId: null,
    fullName: "Berthé Seydou",
    email: "seydou@example.com",
    companyId: null,
    companyName: null,
    countryCode: "CI",
    englishLevel: "B2",
    status: "active",
    teacherId: null,
    teacherName: "Stanislas N'goran",
    classId: null,
    className: "B2",
    planId: "plan-1",
    planSlug: "booster",
    planName: "Booster",
    renewalDate: "2027-01-31",
    nextPaymentDate: "2027-01-31",
    nextPaymentType: "renewal",
    daysLeft: 40,
    pendingCompletionFcfa: 0,
    pendingCompletionDueDate: null,
    enrolledAt: "2026-01-01",
    notes: "Consistent participation.",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    subscriptions: manySubs,
    events: Array.from({ length: 9 }, (_, i) => ({
      id: `evt-${i + 1}`,
      learnerId: "lrn-1",
      type: "note" as const,
      fromValue: null,
      toValue: `Event note ${i + 1}`,
      actorName: "Hannah",
      createdAt: "2026-12-01T00:00:00Z",
    })),
  };

  it("renders cards expanded by default, collapses on arrow click, and enables internal scroll for > 8 rows", () => {
    render(
      <LearnerDetailView
        learner={baseLearner}
        plans={[]}
        teachers={[]}
        canBrowseDirectory={true}
      />
    );

    // Expanded by default, without redundant check-ins card
    expect(screen.queryByText(/30 \/ 60 \/ 90-Day Check-ins/i)).toBeNull();
    expect(screen.getByText("Event note 1")).toBeInTheDocument();
    expect(screen.getByText("Consistent participation.")).toBeInTheDocument();

    // Scroll applied when > 8 records/events
    const timelineList = screen.getByText("Event note 1").closest("ol");
    expect(timelineList).toHaveClass("overflow-y-auto");

    // Collapse Operations Notes via header arrow
    fireEvent.click(
      screen.getByRole("button", { name: /Collapse Operations Notes/i })
    );
    expect(screen.queryByText("Consistent participation.")).toBeNull();

    // Re-expand
    fireEvent.click(
      screen.getByRole("button", { name: /Expand Operations Notes/i })
    );
    expect(screen.getByText("Consistent participation.")).toBeInTheDocument();
  });
});
