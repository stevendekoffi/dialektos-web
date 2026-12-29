import * as React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FinanceOperationDialog } from "@/components/finance/finance-operation-dialog";
import { TeacherPayrollPanel } from "@/components/finance/teacher-payroll-panel";
import type { FinanceOperationEntry, TeacherPayrollData } from "@/lib/data/types";
import type { FinanceOperationFilters } from "@/lib/validation/finance";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/finance/operations/payroll",
  useSearchParams: () => new URLSearchParams("teacherId=teacher-1"),
}));

vi.mock("@/app/(staff)/finance/operations/actions", () => ({
  createFinanceOperationAction: vi.fn(),
  updateFinanceOperationAction: vi.fn(),
  deleteFinanceOperationAction: vi.fn(async () => ({
    ok: true,
    data: { id: "finop-pending-1" },
  })),
  saveTeacherRatesAction: vi.fn(async () => ({
    ok: true,
    data: {
      live_session: 40000,
      call: 23000,
      workout: 5000,
      weekend_activity: 0,
      unit_test: 0,
    },
  })),
  recordTeacherPayoutAction: vi.fn(async () => ({
    ok: true,
    data: { id: "finop-1" },
  })),
  markTeacherPayoutPaidAction: vi.fn(async () => ({
    ok: true,
    data: { id: "finop-pending-1" },
  })),
}));

const BASE_FILTERS: FinanceOperationFilters = {
  year: "2026",
  month: "2026-12",
  from: "2026-12-01",
  to: "2026-12-31",
  q: "",
  sortField: "entry_date",
  sortDir: "desc",
  page: 1,
  size: 10,
};

const SAMPLE_PAYOUT_ENTRY: FinanceOperationEntry = {
  id: "finop-payout-1",
  flow: "expense",
  category: "Teacher Payout",
  amountFcfa: 104500,
  entryDate: "2026-12-28",
  counterparty: "Sarah Jenkins",
  paymentMethod: "Wave",
  note: "Payroll Dec 2026",
  teacherId: "teacher-1",
  payoutPeriod: "2026-12",
  basePayoutFcfa: 103000,
  transactionFeesFcfa: 1500,
  payoutStatus: "paid",
  createdByName: "Admin",
  createdAt: "2026-12-28T10:00:00Z",
  updatedAt: "2026-12-28T10:00:00Z",
};

const SAMPLE_PENDING_ENTRY: FinanceOperationEntry = {
  id: "finop-pending-1",
  flow: "expense",
  category: "Teacher Payout",
  amountFcfa: 80000,
  entryDate: "2026-12-28",
  counterparty: "Marc Kouassi",
  paymentMethod: "OM",
  note: "Queued Dec 2026",
  teacherId: "teacher-2",
  payoutPeriod: "2026-12",
  basePayoutFcfa: 80000,
  transactionFeesFcfa: 0,
  payoutStatus: "pending",
  createdByName: "Admin",
  createdAt: "2026-12-28T10:00:00Z",
  updatedAt: "2026-12-28T10:00:00Z",
};

const SAMPLE_PAYROLL_DATA: TeacherPayrollData = {
  teachers: [
    {
      id: "teacher-1",
      fullName: "Sarah Jenkins",
      email: "sarah@dialektos.com",
      status: "active",
      paymentMethods: [{ method: "Wave", phoneNumber: "+225 0700000001" }],
    },
    {
      id: "teacher-2",
      fullName: "Marc Kouassi",
      email: "marc@dialektos.com",
      status: "active",
      paymentMethods: [{ method: "OM", phoneNumber: "+225 0700000002" }],
    },
  ],
  selectedTeacher: {
    id: "teacher-1",
    fullName: "Sarah Jenkins",
    email: "sarah@dialektos.com",
    status: "active",
    paymentMethods: [{ method: "Wave", phoneNumber: "+225 0700000001" }],
  },
  rates: {
    live_session: 40000,
    call: 23000,
    workout: 5000,
    weekend_activity: 0,
    unit_test: 0,
  },
  actionCounts: {
    live_session: 2,
    call: 1,
    workout: 2,
    weekend_activity: 0,
    unit_test: 0,
  },
  actions: [
    {
      id: "act-1",
      actionDate: "2026-12-10",
      taskType: "live_session",
      callSubtype: null,
      participantLabel: "B2 Group",
      cefrLevel: "B2",
      topicComment: "Presentations",
      totalScore: null,
      maxScore: null,
    },
    {
      id: "act-2",
      actionDate: "2026-12-12",
      taskType: "workout",
      callSubtype: null,
      participantLabel: "Amina Diallo",
      cefrLevel: "B2",
      topicComment: "Grammar drill",
      totalScore: null,
      maxScore: null,
    },
  ],
  teacherPayouts: [SAMPLE_PAYOUT_ENTRY],
  pendingPayouts: [SAMPLE_PENDING_ENTRY],
};

describe("TeacherPayrollPanel & Fee Reconciliation UI", () => {
  it("shows only checked actions via Included actions dropdown and filters teachers via search box", () => {
    render(
      <TeacherPayrollPanel
        data={SAMPLE_PAYROLL_DATA}
        filters={BASE_FILTERS}
        years={["2026"]}
        months={["2026-12"]}
        canWrite={true}
        onEditPayout={vi.fn()}
      />
    );

    // Searchable Teacher selector opens a search input
    const teacherTrigger = screen.getByRole("button", { name: "Teacher" });
    fireEvent.click(teacherTrigger);
    const teacherSearchInput = screen.getByPlaceholderText("Type teacher name...");
    fireEvent.change(teacherSearchInput, { target: { value: "Marc" } });
    expect(screen.getByRole("option", { name: "Marc Kouassi" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Sarah Jenkins" })).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });

    // Initially only Live Sessions & Calls rows are visible
    expect(screen.getByLabelText("Live Sessions rate (FCFA)")).toBeInTheDocument();
    expect(screen.getByLabelText("Calls rate (FCFA)")).toBeInTheDocument();
    expect(screen.queryByLabelText("Workouts rate (FCFA)")).not.toBeInTheDocument();
    expect(screen.getByTestId("base-payout-total").textContent).toContain("103");

    // Open Included actions checklist dropdown & check Workouts -> Workouts row appears & total updates
    fireEvent.click(screen.getByRole("button", { name: /Included actions \(2\)/i }));
    const workoutMenuCb = screen.getByRole("menuitemcheckbox", {
      name: /Workouts/i,
    });
    expect(workoutMenuCb).toHaveAttribute("aria-checked", "false");
    fireEvent.click(workoutMenuCb);

    expect(screen.getByLabelText("Workouts rate (FCFA)")).toBeInTheDocument();
    expect(screen.getByTestId("base-payout-total").textContent).toContain("113");
  });

  it("shows live auto-computed transaction fees inside Record as Paid and Mark Paid dialogs", () => {
    render(
      <TeacherPayrollPanel
        data={SAMPLE_PAYROLL_DATA}
        filters={BASE_FILTERS}
        years={["2026"]}
        months={["2026-12"]}
        canWrite={true}
        onEditPayout={vi.fn()}
      />
    );

    // Direct Record as Paid flow
    fireEvent.click(screen.getByRole("button", { name: /Record as Paid/i }));
    const totalInput = screen.getByLabelText(/Total paid out \(FCFA\)/i);
    expect(totalInput).toHaveValue(103000);
    fireEvent.change(totalInput, { target: { value: "105500" } });
    expect(screen.getByText(/2[\s\u00a0\u202f]500 FCFA/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // Pending -> Mark Paid flow
    fireEvent.click(screen.getByRole("button", { name: /Mark Paid/i }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Mark Payout as Paid")).toBeInTheDocument();
    const pendingTotalInput = within(dialog).getByLabelText(
      /Total paid out \(FCFA\)/i
    );
    expect(pendingTotalInput).toHaveValue(80000);
    fireEvent.change(pendingTotalInput, { target: { value: "81500" } });
    expect(
      within(dialog).getByText(/1[\s\u00a0\u202f]500 FCFA/)
    ).toBeInTheDocument();
  });

  it("displays base payout and recomputes transaction fees live when editing a Teacher Payout entry", () => {
    render(
      <FinanceOperationDialog
        open={true}
        onOpenChange={vi.fn()}
        initialFlow="expense"
        entry={SAMPLE_PAYOUT_ENTRY}
      />
    );

    expect(screen.getByText("Base payout (calculated)")).toBeInTheDocument();
    const totalInput = screen.getByLabelText(/Total paid out \(FCFA\)/i);
    expect(totalInput).toHaveValue(104500);

    fireEvent.change(totalInput, { target: { value: "107000" } });
    expect(screen.getByText(/4[\s\u00a0\u202f]000 FCFA/)).toBeInTheDocument();
  });
});
