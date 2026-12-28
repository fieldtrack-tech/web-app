"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useOrgSessions, useForceCheckout } from "@/hooks/queries/useSessions";
import { PageHeader, EmptyState, Pagination } from "@/components/ui";
import { ErrorBanner } from "@/components/ErrorBanner";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ActivityBadge } from "@/components/ActivityBadge";
import { formatDate, formatDuration, formatKm } from "@/lib/utils";
import type { ActivityStatus, AttendanceSession } from "@/types";

type FilterTab = "all" | "active" | "recent" | "inactive";

function deriveStatus(session: AttendanceSession): ActivityStatus {
  if (!session.checkout_at) return "ACTIVE";
  const lastTs = new Date(session.checkout_at).getTime();
  return Date.now() - lastTs < 86_400_000 ? "RECENT" : "INACTIVE";
}

export default function AdminSessionsPage() {
  const { permissions } = useAuth();
  const [tab, setTab] = useState<FilterTab>("all");
  const [page, setPage] = useState(1);
  const LIMIT = 100;
  const forceCheckoutMutation = useForceCheckout();

  const { data, isLoading, error, refetch } = useOrgSessions(page, LIMIT, tab);
  const sessionData = data?.data;

  const grouped = useMemo(() => {
    const latestByEmployee = new Map<string, { latest: AttendanceSession; time: number }>();
    for (const session of sessionData ?? []) {
      const previous = latestByEmployee.get(session.employee_id);
      const time = Date.parse(session.checkin_at);
      if (!previous || time > previous.time) {
        latestByEmployee.set(session.employee_id, { latest: session, time });
      }
    }

    const rows = Array.from(latestByEmployee, ([employeeId, { latest, time }]) => {
      const status = latest.activityStatus ?? deriveStatus(latest);
      return { employeeId, latest, status, time };
    });

    // Sort by status priority: ACTIVE → RECENT → INACTIVE, then by checkin_at DESC
    const statusPriority = (s: ActivityStatus): number =>
      s === "ACTIVE" ? 1 : s === "RECENT" ? 2 : 3;
    return rows.sort((a, b) => {
      const diff = statusPriority(a.status) - statusPriority(b.status);
      if (diff !== 0) return diff;
      return b.time - a.time;
    });
  }, [sessionData]);

  if (!permissions.viewOrgSessions) return null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="All Sessions"
        subtitle={isLoading ? "Loading…" : `${grouped.length} employee${grouped.length !== 1 ? "s" : ""} with session activity`}
      />

      <div className="flex flex-wrap gap-1 rounded-lg bg-surface-container-high p-1 w-fit max-w-full">
        {(["all", "active", "recent", "inactive"] as const).map((k) => (
          <button
            key={k}
            onClick={() => { setTab(k as FilterTab); setPage(1); }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${tab === k ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-on-surface"}`}
          >
            {k.toUpperCase()}
          </button>
        ))}
      </div>

      {error ? <ErrorBanner error={error} onRetry={() => void refetch()} /> : null}

      {isLoading ? (
        <LoadingSkeleton variant="table" />
      ) : grouped.length === 0 ? (
        <EmptyState
          title={tab === "all" ? "No sessions yet" : `No ${tab.toLowerCase()} sessions`}
          description={tab === "all" ? "Session activity will appear here once employees check in." : "Try a different filter."}
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="data-table w-full">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Latest Check-in</th>
                <th>Check-out</th>
                <th>Distance</th>
                <th>Duration</th>
                <th>Status</th>
                <th>Map</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {grouped.map((row) => (
                <tr key={row.employeeId}>
                  <td>
                    <Link href={`/admin/employees/${row.employeeId}`} className="font-medium hover:text-primary transition-colors">
                      {row.latest.employee_name ?? row.employeeId}
                    </Link>
                  </td>
                  <td>{formatDate(row.latest.checkin_at)}</td>
                  <td>{row.latest.checkout_at ? formatDate(row.latest.checkout_at) : "Live"}</td>
                  <td>{formatKm(row.latest.total_distance_km)}</td>
                  <td>{formatDuration(row.latest.total_duration_seconds ?? 0)}</td>
                  <td><ActivityBadge status={row.status} /></td>
                  <td>
                    <Link href={`/admin/sessions/${row.latest.id}/locations`} className="btn-icon w-7 h-7 rounded-lg">
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </td>
                  <td>
                    {row.status === "ACTIVE" && (
                      <button
                        onClick={() => {
                          if (confirm(`Force checkout ${row.latest.employee_name ?? row.employeeId}?`)) {
                            forceCheckoutMutation.mutate(row.employeeId);
                          }
                        }}
                        disabled={forceCheckoutMutation.isPending}
                        className="btn-icon w-7 h-7 rounded-lg text-error hover:bg-error/10"
                        title="Force checkout"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!isLoading && (data?.pagination.total ?? 0) > 0 ? (
        <Pagination
          page={page}
          hasMore={page < (data?.pagination.totalPages ?? 0)}
          onPrev={() => setPage((value) => Math.max(1, value - 1))}
          onNext={() => setPage((value) => value + 1)}
          onGoToPage={setPage}
          showing={sessionData?.length ?? 0}
          total={data?.pagination.total ?? 0}
          totalPages={data?.pagination.totalPages ?? 0}
          limit={LIMIT}
        />
      ) : null}
    </div>
  );
}
