import type {
  CreateFinanceOperationInput,
  FinanceOperationEntry,
  FinanceOperationsListResult,
  FinanceOperationsRepository,
  UpdateFinanceOperationInput,
} from "@/lib/data/types";
import { createSeedStore, type MockStore } from "@/lib/data/mock/seed";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import { computePayoutTransactionFees } from "@/lib/domain/finance-ops";
import type { FinanceOperationFilters } from "@/lib/validation/finance";

declare global {
  var __dialektosMockStore: MockStore | undefined;
}

function getSharedMockStore(): MockStore {
  if (!globalThis.__dialektosMockStore) {
    globalThis.__dialektosMockStore = createSeedStore();
  }
  return globalThis.__dialektosMockStore;
}

function applyFilters(
  rows: FinanceOperationEntry[],
  filters: Omit<FinanceOperationFilters, "page" | "size" | "sortField" | "sortDir">
): FinanceOperationEntry[] {
  const q = filters.q.toLowerCase();
  return rows.filter((entry) => {
    if (entry.payoutStatus === "pending") {
      return false;
    }
    if (entry.entryDate < filters.from || entry.entryDate > filters.to) {
      return false;
    }
    if (filters.flow && entry.flow !== filters.flow) {
      return false;
    }
    if (
      filters.category &&
      entry.category.toLowerCase() !== filters.category.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      const hay = [
        entry.category,
        entry.counterparty,
        entry.paymentMethod,
        entry.note,
        entry.createdByName,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function sortEntries(
  rows: FinanceOperationEntry[],
  sortField: FinanceOperationFilters["sortField"],
  sortDir: FinanceOperationFilters["sortDir"]
): FinanceOperationEntry[] {
  const factor = sortDir === "asc" ? 1 : -1;
  const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

  return [...rows].sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "entry_date":
        cmp = a.entryDate.localeCompare(b.entryDate);
        if (cmp === 0) cmp = a.createdAt.localeCompare(b.createdAt);
        break;
      case "flow":
        cmp = collator.compare(a.flow, b.flow);
        break;
      case "category":
        cmp = collator.compare(a.category, b.category);
        break;
      case "counterparty":
        cmp = collator.compare(a.counterparty, b.counterparty);
        break;
      case "amount":
        cmp = a.amountFcfa - b.amountFcfa;
        break;
    }
    return cmp * factor;
  });
}

export function createMockFinanceOperationsRepository(
  customStore?: MockStore
): FinanceOperationsRepository {
  const store = customStore ?? getSharedMockStore();

  return {
    async list(
      filters: FinanceOperationFilters
    ): Promise<FinanceOperationsListResult> {
      const periodBase = applyFilters(store.financeOperations, {
        ...filters,
        flow: undefined,
        category: undefined,
        q: "",
      });

      const categoriesSet = new Set<string>();
      let incomeTotalFcfa = 0;
      let expenseTotalFcfa = 0;
      for (const row of periodBase) {
        categoriesSet.add(row.category);
        if (row.flow === "income") incomeTotalFcfa += row.amountFcfa;
        else expenseTotalFcfa += row.amountFcfa;
      }

      const filtered = applyFilters(store.financeOperations, filters);
      const sorted = sortEntries(filtered, filters.sortField, filters.sortDir);
      const total = sorted.length;
      const totalPages = Math.max(1, Math.ceil(total / filters.size));
      const safePage = Math.min(Math.max(1, filters.page), totalPages);
      const start = (safePage - 1) * filters.size;

      return {
        items: sorted.slice(start, start + filters.size),
        total,
        page: safePage,
        size: filters.size,
        totalPages,
        incomeTotalFcfa,
        expenseTotalFcfa,
        categories: Array.from(categoriesSet).sort((a, b) => a.localeCompare(b)),
      };
    },

    async listAvailablePeriods(): Promise<{ years: string[]; months: string[] }> {
      const todayIso = getTodayIsoInParis();
      const years = new Set<string>([todayIso.slice(0, 4)]);
      const months = new Set<string>([todayIso.slice(0, 7)]);

      for (const row of store.financeOperations) {
        if (row.payoutStatus === "pending") continue;
        if (row.entryDate.length >= 7) {
          years.add(row.entryDate.slice(0, 4));
          months.add(row.entryDate.slice(0, 7));
        }
      }

      return {
        years: Array.from(years).sort((a, b) => b.localeCompare(a)),
        months: Array.from(months).sort((a, b) => b.localeCompare(a)),
      };
    },

    async exportRows(
      filters: Omit<FinanceOperationFilters, "page" | "size">
    ): Promise<FinanceOperationEntry[]> {
      const filtered = applyFilters(store.financeOperations, filters);
      return sortEntries(filtered, filters.sortField, filters.sortDir);
    },

    async create(
      input: CreateFinanceOperationInput,
      actorName = "Dialektos Staff"
    ): Promise<FinanceOperationEntry> {
      const nowIso = new Date().toISOString();
      const amountFcfa = Math.round(input.amountFcfa);
      const basePayoutFcfa =
        input.basePayoutFcfa != null ? Math.round(input.basePayoutFcfa) : null;
      const transactionFeesFcfa =
        basePayoutFcfa != null
          ? computePayoutTransactionFees(basePayoutFcfa, amountFcfa)
          : Math.max(0, Math.round(input.transactionFeesFcfa ?? 0));

      const created: FinanceOperationEntry = {
        id: `finop-${crypto.randomUUID().slice(0, 8)}`,
        flow: input.flow,
        category: input.category.trim(),
        amountFcfa,
        entryDate: input.entryDate.slice(0, 10),
        counterparty: (input.counterparty ?? "").trim(),
        paymentMethod: (input.paymentMethod ?? "").trim(),
        note: (input.note ?? "").trim(),
        teacherId: input.teacherId ?? null,
        payoutPeriod: (input.payoutPeriod ?? "").trim(),
        basePayoutFcfa,
        transactionFeesFcfa,
        payoutStatus: input.payoutStatus ?? "paid",
        createdByName: actorName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.financeOperations.unshift(created);
      return created;
    },

    async update(
      id: string,
      input: UpdateFinanceOperationInput
    ): Promise<FinanceOperationEntry> {
      const idx = store.financeOperations.findIndex((e) => e.id === id);
      if (idx === -1) throw new Error("Finance operation entry not found.");
      const existing = store.financeOperations[idx];
      const nextAmount =
        input.amountFcfa !== undefined
          ? Math.round(input.amountFcfa)
          : existing.amountFcfa;
      const nextBase =
        input.basePayoutFcfa !== undefined
          ? input.basePayoutFcfa != null
            ? Math.round(input.basePayoutFcfa)
            : null
          : (existing.basePayoutFcfa ?? null);
      const nextFees =
        nextBase != null
          ? computePayoutTransactionFees(nextBase, nextAmount)
          : input.transactionFeesFcfa !== undefined
            ? Math.max(0, Math.round(input.transactionFeesFcfa))
            : (existing.transactionFeesFcfa ?? 0);

      const updated: FinanceOperationEntry = {
        ...existing,
        flow: input.flow ?? existing.flow,
        category: input.category !== undefined ? input.category.trim() : existing.category,
        amountFcfa: nextAmount,
        entryDate:
          input.entryDate !== undefined
            ? input.entryDate.slice(0, 10)
            : existing.entryDate,
        counterparty:
          input.counterparty !== undefined
            ? input.counterparty.trim()
            : existing.counterparty,
        paymentMethod:
          input.paymentMethod !== undefined
            ? input.paymentMethod.trim()
            : existing.paymentMethod,
        note: input.note !== undefined ? input.note.trim() : existing.note,
        teacherId:
          input.teacherId !== undefined
            ? input.teacherId
            : (existing.teacherId ?? null),
        payoutPeriod:
          input.payoutPeriod !== undefined
            ? input.payoutPeriod.trim()
            : (existing.payoutPeriod ?? ""),
        basePayoutFcfa: nextBase,
        transactionFeesFcfa: nextFees,
        payoutStatus:
          input.payoutStatus !== undefined
            ? input.payoutStatus
            : (existing.payoutStatus ?? "paid"),
        updatedAt: new Date().toISOString(),
      };
      store.financeOperations[idx] = updated;
      return updated;
    },

    async remove(id: string): Promise<void> {
      const idx = store.financeOperations.findIndex((e) => e.id === id);
      if (idx === -1) throw new Error("Finance operation entry not found.");
      store.financeOperations.splice(idx, 1);
    },
  };
}
