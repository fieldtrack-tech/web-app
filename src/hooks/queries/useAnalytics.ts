import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { analyticsApi, type DateRange } from "@/lib/api/analytics";
import type { TopPerformerMetric } from "@/types";

const DEFAULT_METRIC: TopPerformerMetric = "distance";

export const analyticsKeys = {
  orgSummary: (range: DateRange) => ["orgSummary", range] as const,
  topPerformers: (metric: TopPerformerMetric, range: DateRange, limit?: number) =>
    ["topPerformers", metric, range, limit] as const,
  sessionTrend: (range: DateRange) => ["sessionTrend", range] as const,
  leaderboard: (metric: TopPerformerMetric, range: DateRange, limit?: number) =>
    ["leaderboard", metric, range, limit] as const,
};

export function useOrgSummary(range: DateRange = {}) {
  return useQuery({
    queryKey: analyticsKeys.orgSummary(range),
    queryFn: ({ signal }) => analyticsApi.orgSummary(range, signal),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

export function useTopPerformers(
  metric: TopPerformerMetric = DEFAULT_METRIC,
  range: DateRange = {},
  limit = 10
) {
  return useQuery({
    queryKey: analyticsKeys.topPerformers(metric, range, limit),
    queryFn: ({ signal }) => analyticsApi.topPerformers(metric, { ...range, limit }, signal),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

export function useSessionTrend(range: DateRange = {}) {
  return useQuery({
    queryKey: analyticsKeys.sessionTrend(range),
    queryFn: ({ signal }) => analyticsApi.sessionTrend(range, signal),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

export function useLeaderboard(
  metric: TopPerformerMetric = DEFAULT_METRIC,
  limit = 50,
  range: DateRange = {}
) {
  return useQuery({
    queryKey: analyticsKeys.leaderboard(metric, range, limit),
    queryFn: ({ signal }) => analyticsApi.leaderboard({ metric, limit, ...range }, signal),
    staleTime: 120_000,
    placeholderData: keepPreviousData,
  });
}
