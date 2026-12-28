import {
  keepPreviousData,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { expensesApi } from "@/lib/api/expenses";
import type { Expense, ExpenseStatus } from "@/types";

export const expenseKeys = {
  all: ["expenses"] as const,
  mine: (page: number, limit: number, status: string) => ["expenses", "mine", page, limit, status] as const,
  summary: (page: number, limit: number) => ["expenses", "summary", page, limit] as const,
  employee: (employeeId: string | null, page: number, limit: number) =>
    ["expenses", "employee", employeeId, page, limit] as const,
  employeePending: (employeeId: string | null) =>
    ["expenses", "employee-pending", employeeId] as const,
};

export function useMyExpenses(page = 1, limit = 50, status = "all") {
  return useQuery({
    queryKey: expenseKeys.mine(page, limit, status),
    queryFn: ({ signal }) => expensesApi.myExpenses(page, limit, status, signal),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useExpenseSummaryByEmployee(page = 1, limit = 50) {
  return useQuery({
    queryKey: expenseKeys.summary(page, limit),
    queryFn: ({ signal }) => expensesApi.summaryByEmployee(page, limit, signal),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useEmployeeOrgExpenses(employeeId: string | null, page = 1, limit = 50) {
  return useQuery({
    queryKey: expenseKeys.employee(employeeId, page, limit),
    queryFn: employeeId
      ? ({ signal }) => expensesApi.adminExpenses(page, limit, { employeeId, status: "all" }, signal)
      : skipToken,
    placeholderData: (previous, query) => query?.queryKey[2] === employeeId ? previous : undefined,
    staleTime: 30_000,
  });
}

export function useEmployeePendingExpenses(employeeId: string | null) {
  return useQuery({
    queryKey: expenseKeys.employeePending(employeeId),
    queryFn: employeeId
      ? async ({ signal }) => {
          const result = await expensesApi.adminExpenses(1, 100, { employeeId, status: "PENDING" }, signal);
          return result.data;
        }
      : skipToken,
    staleTime: 30_000,
  });
}

export function useSubmitExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: expensesApi.submit,
    onSuccess: () => qc.invalidateQueries({ queryKey: expenseKeys.all }),
  });
}

export function useReviewExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
      rejectionComment,
    }: {
      id: string;
      employeeId: string;
      status: Extract<ExpenseStatus, "APPROVED" | "REJECTED">;
      rejectionComment?: string;
    }) => expensesApi.review(id, status, rejectionComment),
    onMutate: async ({ id, employeeId }) => {
      const key = expenseKeys.employeePending(employeeId);
      await qc.cancelQueries({ queryKey: key, exact: true });
      const previous = qc.getQueryData<Expense[]>(key);
      if (!previous) return;
      qc.setQueryData(key, previous.filter((expense) => expense.id !== id));
      const optimistic = qc.getQueryState(key);
      if (optimistic) return { key, previous, optimistic };
    },
    onError: (_err, _vars, context) => {
      if (!context) return;
      const current = qc.getQueryState(context.key);
      // Structural sharing can reuse the same array after a successful refetch.
      if (current && current.data === context.optimistic.data && current.dataUpdateCount === context.optimistic.dataUpdateCount) {
        qc.setQueryData(context.key, context.previous);
      }
    },
    onSettled: (_data, _error, { employeeId }) => {
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: ["employees", "profile", employeeId] });
      void qc.invalidateQueries({ queryKey: ["adminDashboard"] });
    },
  });
}
