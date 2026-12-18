import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LearnerProgressReportView } from "@/components/learners/learner-progress-report-view";
import { RenewalBadge } from "@/components/learners/renewal-badge";
import { StatusTabs } from "@/components/learners/status-tabs";
import { TrackAttendanceDrawer } from "@/components/operations/track-attendance-drawer";
import type { LearnerProgressReport } from "@/lib/data/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/learners/learner-1/report",
}));

vi.mock("@/app/(staff)/operations/attendance/actions", () => ({
  createAttendanceAction: vi.fn(),
  updateAttendanceAction: vi.fn(),
}));

describe("RenewalBadge", () => {
  it("renders urgent styling when daysLeft <= 7", () => {
    const { container } = render(<RenewalBadge daysLeft={3} />);
    expect(screen.getByText("3 days left")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("bg-rose-50");
  });

  it("renders plain text when daysLeft > 7", () => {
    const { container } = render(<RenewalBadge daysLeft={18} />);
    expect(screen.getByText("18 days left")).toBeInTheDocument();
    expect(container.firstChild).not.toHaveClass("bg-rose-50");
  });

  it("renders overdue message with negative days when daysLeft < 0", () => {
    render(<RenewalBadge daysLeft={-2} />);
    expect(screen.getByText("Expired -2 days")).toBeInTheDocument();
  });
});

describe("StatusTabs", () => {
  it("displays clean status tabs and treats Expiring & Expired as mutually exclusive", () => {
    const onSelectStatus = vi.fn();
    const onToggleUrgentRenewal = vi.fn();
    const onToggleExpiredRenewal = vi.fn();
    const { rerender } = render(
      <StatusTabs
        activeStatus="active"
        activeRenewal={undefined}
        shownCount={10}
        filteredTotal={31}
        onSelectStatus={onSelectStatus}
        onToggleUrgentRenewal={onToggleUrgentRenewal}
        onToggleExpiredRenewal={onToggleExpiredRenewal}
      />
    );

    expect(screen.getByText("Showing 10 of 31 learners")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Active" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByRole("button", { name: /Expiring/i })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(screen.getByRole("button", { name: "Expired" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );

    rerender(
      <StatusTabs
        activeStatus={undefined}
        activeRenewal="expired"
        shownCount={4}
        filteredTotal={4}
        onSelectStatus={onSelectStatus}
        onToggleUrgentRenewal={onToggleUrgentRenewal}
        onToggleExpiredRenewal={onToggleExpiredRenewal}
      />
    );

    expect(screen.getByRole("tab", { name: "Active" })).toHaveAttribute(
      "aria-selected",
      "false"
    );
    expect(screen.getByRole("button", { name: /Expiring/i })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(screen.getByRole("button", { name: "Expired" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    fireEvent.click(screen.getByRole("tab", { name: "Paused" }));
    expect(onSelectStatus).toHaveBeenCalledWith("paused");

    fireEvent.click(screen.getByRole("button", { name: /Expiring/i }));
    expect(onToggleUrgentRenewal).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Expired" }));
    expect(onToggleExpiredRenewal).toHaveBeenCalledTimes(1);
  });
});

function buildSampleReport(
  level: "A2" | "B1",
  dictationsCount: number
): LearnerProgressReport {
  return {
    learnerId: "learner-1",
    learnerName: "Test Learner",
    currentLevel: level,
    filters: {
      preset: "30d",
      from: "2026-11-19",
      to: "2026-12-18",
      thirtyDaysFrom: "2026-11-19",
      thirtyDaysTo: "2026-12-18",
    },
    callsLast30Days: {
      total: 2 + dictationsCount,
      conversations: 2,
      dictations: dictationsCount,
    },
    timeframeCalls: {
      total: 2 + dictationsCount,
      conversations: 2,
      dictations: dictationsCount,
    },
    hasTransitionedAcrossScales: false,
    trackA: {
      scale: 10,
      label: "A1 / A2 Speaking (/10)",
      callCount: level === "A2" ? 2 : 0,
      gradedCount: level === "A2" ? 2 : 0,
      avgScore: level === "A2" ? 8 : null,
      maxScore: 10,
      criteria: [],
      cohortLevelLabel: "A2",
      cohortAvgScore: 7.5,
      cohortCallCount: 4,
    },
    trackB: {
      scale: 20,
      label: "B1 – C1 Speaking (/20)",
      callCount: level === "B1" ? 2 : 0,
      gradedCount: level === "B1" ? 2 : 0,
      avgScore: level === "B1" ? 16 : null,
      maxScore: 20,
      criteria: [],
      cohortLevelLabel: "B1",
      cohortAvgScore: 14,
      cohortCallCount: 4,
    },
    currentCohortBenchmark: {
      level,
      maxScore: level === "A2" ? 10 : 20,
      avgScore: level === "A2" ? 7.5 : 14,
      callCount: 4,
    },
    dictation: {
      callCount: dictationsCount,
      gradedCount: dictationsCount,
      avgScore: dictationsCount > 0 ? 8.5 : null,
      maxScore: 10,
      avgDictationScore: dictationsCount > 0 ? 6.5 : null,
      avgReadingPronunciationScore: dictationsCount > 0 ? 2 : null,
    },
    unitTests: {
      takenCount: 1,
      gradedCount: 1,
      avgScore: 28,
      maxScore: 50,
      weakestTests: [],
    },
    weekendActivitiesCount: 1,
    workoutsCount: 2,
    liveSessionsCount: 1,
    liveSessionsAttendance: {
      totalSessions: 4,
      attendedCount: 3,
      absentCount: 1,
    },
  };
}

describe("LearnerProgressReportView Dictation & Status visibility", () => {
  it("hides Status badge and Dictation completely for B1 learners", () => {
    render(
      <LearnerProgressReportView
        learner={{
          id: "learner-1",
          fullName: "Koffi B1",
          email: "koffi@example.com",
          status: "active",
          englishLevel: "B1",
        }}
        report={buildSampleReport("B1", 1)}
      />
    );

    expect(screen.queryByText("Active")).not.toBeInTheDocument();
    expect(screen.queryByText(/Dictation/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Live session in timeframe/i)).not.toBeInTheDocument();
    expect(screen.getByText("Live Sessions Attendance")).toBeInTheDocument();
    expect(screen.getByText(/3 \/ 4/)).toBeInTheDocument();
    expect(screen.getByText(/absence/i)).toBeInTheDocument();
    expect(screen.queryByText(/Excused/i)).not.toBeInTheDocument();
  });

  it("hides Dictation for A2 learners when dictation count is 0, and shows it when > 0", () => {
    const { rerender } = render(
      <LearnerProgressReportView
        learner={{
          id: "learner-1",
          fullName: "Awa A2",
          email: "awa@example.com",
          status: "active",
          englishLevel: "A2",
        }}
        report={buildSampleReport("A2", 0)}
      />
    );

    expect(screen.queryByText(/Dictation/i)).not.toBeInTheDocument();

    rerender(
      <LearnerProgressReportView
        learner={{
          id: "learner-1",
          fullName: "Awa A2",
          email: "awa@example.com",
          status: "active",
          englishLevel: "A2",
        }}
        report={buildSampleReport("A2", 2)}
      />
    );

    expect(screen.getByText("Dictation Calls")).toBeInTheDocument();
  });

  it("renders Coach Advice box and shows printable Recommendations block only when comment is non-empty", () => {
    render(
      <LearnerProgressReportView
        learner={{
          id: "learner-1",
          fullName: "Koffi B1",
          email: "koffi@example.com",
          status: "active",
          englishLevel: "B1",
        }}
        report={buildSampleReport("B1", 0)}
      />
    );

    const textarea = screen.getByLabelText(/Coach Advice/i);
    expect(
      screen.queryByText("Recommendations & Next Steps")
    ).not.toBeInTheDocument();

    fireEvent.change(textarea, {
      target: { value: "Focus on past tense irregular verbs before next unit." },
    });

    expect(
      screen.getByText("Recommendations & Next Steps")
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Focus on past tense irregular verbs before next unit.",
        { selector: "p" }
      )
    ).toBeInTheDocument();
  });
});

describe("TrackAttendanceDrawer Individual learner session mode", () => {
  it("hides CEFR Level select and populates level automatically when searching and selecting a learner", () => {
    render(
      <TrackAttendanceDrawer
        open={true}
        onOpenChange={vi.fn()}
        options={{
          teachers: [
            { id: "t-1", fullName: "Coach Fabrice", status: "active" },
          ],
          learners: [
            {
              id: "l-1",
              fullName: "Koffi Yao",
              englishLevel: "B2",
              status: "active",
            },
          ],
        }}
      />
    );

    expect(screen.getByText("Select CEFR level")).toBeInTheDocument();
    const checkbox = screen.getByLabelText(/Individual learner session/i);
    fireEvent.click(checkbox);

    expect(screen.queryByText("Select CEFR level")).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(
      "Type learner name to search..."
    );
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "Koffi" } });

    const optionBtn = screen.getByRole("option", { name: /Koffi Yao/i });
    fireEvent.mouseDown(optionBtn);

    expect(screen.getByText("B2 Upper-Int")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Present" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Absent" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excused" })).toBeInTheDocument();
  });
});
