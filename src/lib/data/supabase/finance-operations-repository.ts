import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type {
  CreateFinanceOperationInput,
  FinanceOperationEntry,
  FinanceOperationsListResult,
  FinanceOperationsRepository,
  UpdateFinanceOperationInput,
} from "@/lib/data/types";
import type { FinanceOperationFlow } from "@/lib/domain/finance-ops";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import { sanitizePostgrestOrTerm } from "@/lib/data/supabase/mappers";
import type {
  FinanceOperationFilters,
  FinanceOpsSortField,
} from "@/lib/validation/finance";

const SORT_COLUMN_MAP: Record<FinanceOpsSortField, string> = {
  entry_date: "entry_date",
  flow: "flow",
  category: "category",
  counterparty: "counterparty",
  amount: "amount_fcfa",
};

type RawFinOpsRow = Database["public"]["Tables"]["finance_operations_entries"]["Row"];

function mapRow(row: RawFinOpsRow): FinanceOperationEntry {
  return {
    id: row.id,
    flow: row.flow as FinanceOperationFlow,
    category: row.category,
    amountFcfa: Number(row.amount_fcfa),
    entryDate: row.entry_date.slice(0, 10),
    counterparty: row.counterparty ?? "",
    paymentMethod: row.payment_method ?? "",
    note: row.note ?? "",
    createdByName: row.created_by_name ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function applyFinOpsFilters<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  T extends { gte: any; lte: any; eq: any; ilike: any; or: any },
>(
  query: T,
  filters: Omit<FinanceOperationFilters, "page" | "size" | "sortField" | "sortDir">
): T {
  let q = query
    .gte("entry_date", filters.from)
    .lte("entry_date", filters.to);

  if (filters.flow) {
    q = q.eq("flow", filters.flow);
  }
  if (filters.category) {
    q = q.ilike("category", filters.category);
  }
  if (filters.q) {
    const safeTerm = sanitizePostgrestOrTerm(filters.q);
    if (safeTerm) {
      q = q.or(
        `category.ilike.%${safeTerm}%,counterparty.ilike.%${safeTerm}%,payment_method.ilike.%${safeTerm}%,note.ilike.%${safeTerm}%`
      );
    }
  }
  return q;
}

export function createSupabaseFinanceOperationsRepository(
  supabase: SupabaseClient<Database>
): FinanceOperationsRepository {
  return {
    async list(
      filters: FinanceOperationFilters
    ): Promise<FinanceOperationsListResult> {
      const sortColumn = SORT_COLUMN_MAP[filters.sortField] ?? "entry_date";
      const ascending = filters.sortDir === "asc";

      let listQuery = supabase
        .from("finance_operations_entries")
        .select("*", { count: "exact" });
      listQuery = applyFinOpsFilters(listQuery, filters);
      listQuery = listQuery.order(sortColumn, { ascending });
      if (sortColumn === "entry_date") {
        listQuery = listQuery.order("created_at", { ascending });
      }

      const fromIdx = (Math.max(1, filters.page) - 1) * filters.size;
      const toIdx = fromIdx + filters.size - 1;

      const [pagedRes, periodSummaryRes] = await Promise.all([
        listQuery.range(fromIdx, toIdx),
        supabase
          .from("finance_operations_entries")
          .select("flow, category, amount_fcfa")
          .gte("entry_date", filters.from)
          .lte("entry_date", filters.to),
      ]);

      if (pagedRes.error) {
        throw new Error(
          `Failed to list finance operations: ${pagedRes.error.message}`
        );
      }
      if (periodSummaryRes.error) {
        throw new Error(
          `Failed to compute finance operations totals: ${periodSummaryRes.error.message}`
        );
      }

      let incomeTotalFcfa = 0;
      let expenseTotalFcfa = 0;
      const categorySet = new Set<string>();
      for (const row of periodSummaryRes.data ?? []) {
        categorySet.add(row.category);
        if (row.flow === "income") {
          incomeTotalFcfa += Number(row.amount_fcfa);
        } else {
          expenseTotalFcfa += Number(row.amount_fcfa);
        }
      }

      const total = pagedRes.count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / filters.size));
      const safePage = Math.min(Math.max(1, filters.page), totalPages);

      return {
        items: (pagedRes.data ?? []).map(mapRow),
        total,
        page: safePage,
        size: filters.size,
        totalPages,
        incomeTotalFcfa,
        expenseTotalFcfa,
        categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b)),
      };
    },

    async listAvailablePeriods(): Promise<{ years: string[]; months: string[] }> {
      const { data, error } = await supabase
        .from("finance_operations_entries")
        .select("entry_date");

      if (error) {
        throw new Error(
          `Failed to fetch finance operation periods: ${error.message}`
        );
      }

      const todayIso = getTodayIsoInParis();
      const years = new Set<string>([todayIso.slice(0, 4)]);
      const months = new Set<string>([todayIso.slice(0, 7)]);

      for (const row of data ?? []) {
        if (row.entry_date && row.entry_date.length >= 7) {
          years.add(row.entry_date.slice(0, 4));
          months.add(row.entry_date.slice(0, 7));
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
      const sortColumn = SORT_COLUMN_MAP[filters.sortField] ?? "entry_date";
      const ascending = filters.sortDir === "asc";

      let query = supabase.from("finance_operations_entries").select("*");
      query = applyFinOpsFilters(query, filters);
      query = query.order(sortColumn, { ascending });
      if (sortColumn === "entry_date") {
        query = query.order("created_at", { ascending });
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(
          `Failed to export finance operations: ${error.message}`
        );
      }

      return (data ?? []).map(mapRow);
    },

    async create(
      input: CreateFinanceOperationInput,
      actorName = "Dialektos Staff"
    ): Promise<FinanceOperationEntry> {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { data, error } = await supabase
        .from("finance_operations_entries")
        .insert({
          flow: input.flow,
          category: input.category.trim(),
          amount_fcfa: Math.round(input.amountFcfa),
          entry_date: input.entryDate.slice(0, 10),
          counterparty: (input.counterparty ?? "").trim(),
          payment_method: (input.paymentMethod ?? "").trim(),
          note: (input.note ?? "").trim(),
          created_by: user?.id ?? null,
          created_by_name: actorName,
        })
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(error?.message || "Failed to record finance operation.");
      }

      return mapRow(data);
    },

    async update(
      id: string,
      input: UpdateFinanceOperationInput
    ): Promise<FinanceOperationEntry> {
      const patch: Database["public"]["Tables"]["finance_operations_entries"]["Update"] =
        {};
      if (input.flow !== undefined) patch.flow = input.flow;
      if (input.category !== undefined) patch.category = input.category.trim();
      if (input.amountFcfa !== undefined) {
        patch.amount_fcfa = Math.round(input.amountFcfa);
      }
      if (input.entryDate !== undefined) {
        patch.entry_date = input.entryDate.slice(0, 10);
      }
      if (input.counterparty !== undefined) {
        patch.counterparty = input.counterparty.trim();
      }
      if (input.paymentMethod !== undefined) {
        patch.payment_method = input.paymentMethod.trim();
      }
      if (input.note !== undefined) patch.note = input.note.trim();

      const { data, error } = await supabase
        .from("finance_operations_entries")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(error?.message || "Failed to update finance operation.");
      }

      return mapRow(data);
    },

    async remove(id: string): Promise<void> {
      const { error } = await supabase
        .from("finance_operations_entries")
        .delete()
        .eq("id", id);

      if (error) {
        throw new Error(error.message || "Failed to delete finance operation.");
      }
    },
  };
}
