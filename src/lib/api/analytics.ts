import { apiGet } from "@/lib/api/client";
import { API } from "@/lib/api/endpoints";
import type {
  AdminDashboardData,
  LeaderboardEntry,
  OrgSummaryData,
  SessionTrendEntry,
  TopPerformerEntry,
  TopPerformerMetric,
  EmployeeMapMarker,
} from "@/types";

export interface DateRange {
  from?: string;
  to?: string;
  [key: string]: string | number | boolean | null | undefined;
}

export const analyticsApi = {
  orgSummary: (params: DateRange, signal?: AbortSignal) =>
    apiGet<OrgSummaryData>(API.orgSummary, stringifyParams(params), signal),

  topPerformers: (
    metric: TopPerformerMetric,
    params: DateRange & { limit?: number },
    signal?: AbortSignal,
  ) =>
    apiGet<TopPerformerEntry[]>(API.topPerformers, stringifyParams({ metric, ...params }), signal),

  sessionTrend: (params: DateRange, signal?: AbortSignal) =>
    apiGet<SessionTrendEntry[]>(API.sessionTrend, stringifyParams(params), signal),

  leaderboard: (params: { metric: TopPerformerMetric; limit?: number } & DateRange, signal?: AbortSignal) =>
    apiGet<LeaderboardEntry[]>(API.leaderboard, stringifyParams(params), signal),

  adminDashboard: (signal?: AbortSignal) => apiGet<AdminDashboardData>(API.adminDashboard, undefined, signal),

  adminMap: (employeeId?: string, signal?: AbortSignal) =>
    apiGet<EmployeeMapMarker[]>(API.adminMap, employeeId ? { employeeId } : undefined, signal),
};

function stringifyParams(
  params: Record<string, string | number | boolean | null | undefined>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== "") out[k] = String(v);
  }
  return out;
}
