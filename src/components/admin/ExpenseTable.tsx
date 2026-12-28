"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Search, X, Download } from "lucide-react";
import {
  useEmployeePendingExpenses,
  useExpenseSummaryByEmployee,
  useReviewExpense,
} from "@/hooks/queries/useExpenses";
import {
  StatusBadge,
  EmptyState,
  Pagination,
  Avatar,
} from "@/components/ui";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { formatCurrency, formatDate } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { API } from "@/lib/api/endpoints";
import { env } from "@/lib/env";
import { useToast } from "@/components/ui/use-toast";

export function ExpenseTable() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [rejectingExpenseId, setRejectingExpenseId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [exporting, setExporting] = useState(false);
  const { toast } = useToast();
  const LIMIT = 50;

  const { data, isLoading } = useExpenseSummaryByEmployee(page, LIMIT);
  const summaries = data?.data ?? [];
  const total = data?.pagination.total ?? 0;
  const totalPages = data?.pagination.totalPages ?? 0;
  const reviewMutation = useReviewExpense();

  const selectedSummary = summaries.find((summary) => summary.employeeId === selectedEmployeeId) ?? null;
  const { data: selectedExpenses = [], isLoading: detailLoading } = useEmployeePendingExpenses(
    selectedSummary?.employeeId ?? null,
  );

  async function handleExport() {
    setExporting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast({
          variant: "destructive",
          title: "Export failed",
          description: "Your session has expired. Log in again and retry.",
        });
        return;
      }
      const token = session.access_token;
      const url = `${env.API_BASE_URL}${API.expensesExport}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(`Export failed: ${res.status}`);
      const blob = await res.blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `expenses-${new Date().toISOString().substring(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Export failed",
        description: error instanceof Error ? error.message : "Could not download the expense export.",
      });
    } finally {
      setExporting(false);
    }
  }

  const term = search.toLowerCase();
  const filtered = !term ? summaries : summaries.filter((summary) =>
    summary.employeeName.toLowerCase().includes(term) ||
    (summary.employeeCode ?? "").toLowerCase().includes(term)
  );

  if (isLoading) return <LoadingSkeleton variant="table" />;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-on-surface-variant" />
          <input
            type="text"
            className="input pl-9 h-9 text-xs"
            aria-label="Search employees awaiting review"
            placeholder="Search employees awaiting review…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="text-xs text-on-surface-variant">
          {filtered.filter((summary) => summary.pendingCount > 0).length} employees require action
        </div>
        <button
          onClick={() => void handleExport()}
          disabled={exporting}
          className="btn-secondary h-9 px-3 text-xs flex items-center gap-1.5 ml-auto"
        >
          <Download className="w-3.5 h-3.5" />
          {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
        <div className="rounded-2xl overflow-hidden bg-surface-container">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Pending</th>
                  <th>Pending Amount</th>
                  <th>Latest Expense</th>
                </tr>
              </thead>
              <tbody>
                {!filtered.length ? (
                  <tr>
                    <td colSpan={4}>
                      <EmptyState
                        title="No pending expenses"
                        description="No employees match the current search or require action."
                      />
                    </td>
                  </tr>
                ) : (
                  filtered.map((summary) => (
                    <tr
                      key={summary.employeeId}
                      className={selectedEmployeeId === summary.employeeId ? "bg-surface-container-high/40" : undefined}
                      onClick={() => setSelectedEmployeeId(summary.employeeId)}
                    >
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={summary.employeeName} size="sm" />
                          <div className="min-w-0">
                            <Link href={`/admin/employees/${summary.employeeId}`} className="font-medium text-on-surface hover:text-primary transition-colors" onClick={(e) => e.stopPropagation()}>
                              {summary.employeeName}
                            </Link>
                            <p className="text-xs text-on-surface-variant">
                              {summary.employeeCode ? `#${summary.employeeCode}` : summary.employeeId}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Review expense claims for ${summary.employeeName}`}
                            aria-pressed={selectedEmployeeId === summary.employeeId}
                            className="btn-secondary ml-auto shrink-0 px-2 py-1 text-xs"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedEmployeeId(summary.employeeId);
                            }}
                          >
                            Review
                          </button>
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={summary.pendingCount > 0 ? "PENDING" : "CLOSED"} />
                        <span className="ml-2 text-sm text-on-surface-variant">{summary.pendingCount}</span>
                      </td>
                      <td className="font-semibold text-on-surface">
                        {summary.pendingAmount > 0 ? formatCurrency(summary.pendingAmount) : "—"}
                      </td>
                      <td className="text-on-surface-variant">
                        {summary.latestExpenseDate ? formatDate(summary.latestExpenseDate) : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl bg-surface-container p-4 space-y-4">
          {!selectedSummary ? (
            <EmptyState
              title="Select an employee"
              description="Choose a row to inspect and action that employee's expense claims."
            />
          ) : detailLoading && selectedExpenses.length === 0 ? (
            <LoadingSkeleton variant="list" />
          ) : (
            <>
              <div>
                <p className="font-manrope font-bold text-on-surface">{selectedSummary.employeeName}</p>
                <p className="text-xs text-on-surface-variant">
                  {selectedSummary.employeeCode ? `#${selectedSummary.employeeCode}` : selectedSummary.employeeId}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-surface-container-high/30 p-3">
                  <p className="section-heading">Pending</p>
                  <p className="font-semibold text-on-surface">{selectedSummary.pendingCount}</p>
                </div>
                <div className="rounded-xl bg-surface-container-high/30 p-3">
                  <p className="section-heading">Amount</p>
                  <p className="font-semibold text-on-surface">{formatCurrency(selectedSummary.pendingAmount)}</p>
                </div>
              </div>

              <div className="space-y-3">
                {selectedExpenses.length === 0 ? (
                  <EmptyState
                    title="No expense details"
                    description="No expense rows were returned for this employee."
                  />
                ) : (
                  selectedExpenses.map((exp) => (
                    <div key={exp.id} className="rounded-xl border border-outline-variant/20 p-3 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium text-on-surface">{exp.description || "Expense claim"}</p>
                          <p className="text-xs text-on-surface-variant">Submitted {formatDate(exp.submitted_at)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-on-surface">{formatCurrency(exp.amount)}</p>
                          <StatusBadge status={exp.status} />
                        </div>
                      </div>

                      {exp.status === "PENDING" ? (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            className="btn-secondary px-3 py-1.5 text-xs text-success-green"
                            onClick={() =>
                              reviewMutation.mutate({
                                id: exp.id,
                                employeeId: selectedSummary.employeeId,
                                status: "APPROVED",
                              })
                            }
                            disabled={reviewMutation.isPending}
                          >
                            <Check className="mr-1 inline-flex h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            className="btn-secondary px-3 py-1.5 text-xs text-error"
                            onClick={() => {
                              setRejectingExpenseId(exp.id);
                              setRejectionReason("");
                            }}
                            disabled={reviewMutation.isPending}
                          >
                            <X className="mr-1 inline-flex h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      ) : null}
                      {rejectingExpenseId === exp.id ? (
                        <div role="dialog" aria-label="Reject expense" className="space-y-2 rounded-lg bg-error/5 p-3">
                          <label htmlFor={`rejection-reason-${exp.id}`} className="text-xs font-medium text-on-surface">
                            Reason for rejection (required)
                          </label>
                          <textarea
                            id={`rejection-reason-${exp.id}`}
                            className="input min-h-20 w-full resize-y text-sm"
                            maxLength={1000}
                            value={rejectionReason}
                            onChange={(event) => setRejectionReason(event.target.value)}
                            placeholder="Explain why this expense is being rejected"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              className="btn-secondary px-3 py-1.5 text-xs"
                              onClick={() => setRejectingExpenseId(null)}
                              disabled={reviewMutation.isPending}
                            >Cancel</button>
                            <button
                              className="btn-primary px-3 py-1.5 text-xs"
                              disabled={reviewMutation.isPending || !rejectionReason.trim()}
                              onClick={() => reviewMutation.mutate({
                                id: exp.id,
                                employeeId: selectedSummary.employeeId,
                                status: "REJECTED",
                                rejectionComment: rejectionReason.trim(),
                              }, { onSuccess: () => setRejectingExpenseId(null) })}
                            >Reject expense</button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <Pagination
        page={page}
        hasMore={page < totalPages}
        onPrev={() => setPage((p) => Math.max(1, p - 1))}
        onNext={() => setPage((p) => p + 1)}
        onGoToPage={setPage}
        showing={filtered.length}
        total={total}
        totalPages={totalPages}
        limit={LIMIT}
      />
    </div>
  );
}
