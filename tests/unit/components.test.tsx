import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RenewalBadge } from "@/components/learners/renewal-badge";
import { StatusTabs } from "@/components/learners/status-tabs";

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
