import { apiGetPaginated, apiPatch, apiPost } from "@/lib/api/client";
import { API } from "@/lib/api/endpoints";
import type { EmployeeExpenseSummary, Expense, ExpenseStatus } from "@/types";

interface AdminExpenseParams {
  employeeId?: string;
  status?: string;
}

export const expensesApi = {
  submit: (payload: {
    amount: number;
    description: string;
    receipt_url?: string;
    extension?: string;
  }) => apiPost<Expense>(API.createExpense, payload),

  myExpenses: (page = 1, limit = 50, status = "all", signal?: AbortSignal) =>
    apiGetPaginated<Expense>(API.expenses, {
      page: String(page),
      limit: String(limit),
      status,
    }, signal),

  adminExpenses: (page = 1, limit = 50, params: AdminExpenseParams = {}, signal?: AbortSignal) =>
    apiGetPaginated<Expense>(API.orgExpenses, {
      page: String(page),
      limit: String(limit),
      ...(params.employeeId ? { employee_id: params.employeeId } : {}),
      ...(params.status ? { status: params.status } : {}),
    }, signal),

  summaryByEmployee: (page = 1, limit = 50, signal?: AbortSignal) =>
    apiGetPaginated<EmployeeExpenseSummary>(API.expensesSummary, {
      page: String(page),
      limit: String(limit),
    }, signal),

  review: (
    id: string,
    status: Extract<ExpenseStatus, "APPROVED" | "REJECTED">,
    rejectionComment?: string,
  ) => apiPatch<Expense>(API.expenseStatus(id), {
    status,
    ...(status === "REJECTED" ? { rejection_comment: rejectionComment } : {}),
  }),

  getReceiptUploadUrl: (extension: "jpg" | "jpeg" | "png" | "webp" | "pdf", mimeType?: string) =>
    apiPost<{ uploadUrl: string; receiptUrl: string }>(API.receiptUploadUrl, {
      extension,
      ...(mimeType ? { mimeType } : {}),
    }),
};
