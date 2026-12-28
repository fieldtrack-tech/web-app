"use client";

import { memo, useMemo, useState } from "react";
import { useOrgSummary, useSessionTrend, useTopPerformers } from "@/hooks/queries/useAnalytics";
import { useDebounce } from "@/hooks/useDebounce";
import { PageHeader, EmptyState } from "@/components/ui";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import dynamic from "next/dynamic";
import { formatDuration, formatKm } from "@/lib/utils";
import { Trophy } from "lucide-react";
import type { TopPerformerMetric } from "@/types";

const OrgAnalyticsChart = dynamic(
  () => import("@/components/charts").then((m) => m.OrgAnalyticsChart),
  { ssr: false, loading: () => <div className="h-[280px] animate-pulse bg-surface-container-high rounded-xl" /> },
);

const METRICS: Array<Extract<TopPerformerMetric, "distance" | "duration" | "sessions">> = [
  "distance",
  "duration",
  "sessions",
];

function defaultFromDate(): string {
  const from = new Date();
  from.setDate(from.getDate() - 29);
  return from.toISOString().slice(0, 10);
}

function metricLabel(metric: TopPerformerMetric): string {
  if (metric === "sessions") return "Sessions";
  if (metric === "duration") return "Duration";
  return "Distance";
}

function metricValue(metric: TopPerformerMetric, entry: { totalDistanceKm?: number; totalDurationSeconds?: number; sessionsCount?: number; totalSessions?: number }) {
  if (metric === "duration") return formatDuration(entry.totalDurationSeconds ?? 0);
  if (metric === "sessions") return String(entry.sessionsCount ?? entry.totalSessions ?? 0);
  return formatKm(entry.totalDistanceKm ?? 0);
}

export default function AdminAnalyticsPage() {
  const [from, setFrom] = useState(defaultFromDate);
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [metric, setMetric] = useState<Extract<TopPerformerMetric, "distance" | "duration" | "sessions">>("distance");

  // Debounce date inputs to avoid firing on every keystroke; metric is instant UX
  // but debounced to avoid rapid consecutive calls when clicking through options.
  const debouncedFrom = useDebounce(from, 400);
  const debouncedTo = useDebounce(to, 400);
  const debouncedMetric = useDebounce(metric, 300);

  const range = useMemo(() => {
    const start = new Date(`${debouncedFrom}T00:00:00.000`);
    const end = new Date(`${debouncedTo}T23:59:59.999`);
    return start <= end ? { from: start.toISOString(), to: end.toISOString() } : null;
  }, [debouncedFrom, debouncedTo]);

  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" subtitle="Organisation-wide performance metrics" />

      <div className="card grid gap-4 md:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
        <label className="space-y-2 text-xs text-on-surface-variant uppercase tracking-wider">
          <span>From</span>
          <input className="input h-10 text-sm" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="space-y-2 text-xs text-on-surface-variant uppercase tracking-wider">
          <span>To</span>
          <input className="input h-10 text-sm" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
        <div className="space-y-2 text-xs text-on-surface-variant uppercase tracking-wider">
          <span>Metric</span>
          <div role="group" aria-label="Analytics metric" className="flex flex-wrap gap-2">
            {METRICS.map((option) => (
              <button
                key={option}
                aria-pressed={option === metric}
                className={option === metric ? "btn-primary px-3 py-2 text-xs" : "btn-secondary px-3 py-2 text-xs"}
                onClick={() => setMetric(option)}
                type="button"
              >
                {metricLabel(option)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {range ? (
        <AnalyticsResults range={range} metric={debouncedMetric} />
      ) : (
        <p role="status">Choose a valid start and end date.</p>
      )}
    </div>
  );
}

const AnalyticsResults = memo(function AnalyticsResults({ range, metric }: {
  range: { from: string; to: string };
  metric: TopPerformerMetric;
}) {
  const { data: summary, isLoading: loadSum } = useOrgSummary(range);
  const { data: trend, isLoading: loadTrend } = useSessionTrend(range);
  const { data: topPerfs = [], isLoading: loadTop } = useTopPerformers(metric, range);
  const chartData = useMemo(() => (trend ?? []).map((row) => ({
    date: row.date,
    sessions: row.sessions,
    distanceKm: Number(row.distance.toFixed(2)),
  })), [trend]);

  return (
    <>
      {/* Summary stat strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total Sessions",    value: String(summary?.totalSessions ?? "—") },
          { label: "Total Distance",    value: formatKm(summary?.totalDistanceKm) },
          { label: "Total Hours",       value: formatDuration(summary?.totalDurationSeconds ?? 0) },
          { label: "Total Expenses",    value: String(summary?.totalExpenses ?? "—") },
        ].map((s) => (
          <div key={s.label} className="card space-y-1 text-center">
            <p className="section-heading">{s.label}</p>
            <p className="font-manrope font-bold text-2xl text-on-surface">
              {loadSum ? <span className="inline-block w-12 h-6 rounded bg-surface-container-high animate-pulse" /> : s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Trend chart */}
      <div className="card space-y-3">
        <p className="font-manrope font-bold text-on-surface">Activity Overview</p>
        {loadTrend ? (
          <LoadingSkeleton variant="card" className="h-52" />
        ) : chartData.length === 0 ? (
          <EmptyState title="No trend data" description="No activity recorded in the selected date range." />
        ) : (
          <OrgAnalyticsChart data={chartData} />
        )}
      </div>

      {/* Top performers */}
      <div className="card space-y-4">
        <p className="font-manrope font-bold text-on-surface flex items-center gap-2">
          <Trophy className="w-4 h-4 text-primary" />
          Top Performers — {metricLabel(metric)}
        </p>
        {loadTop ? (
          <LoadingSkeleton variant="list" />
        ) : topPerfs.length === 0 ? (
          <EmptyState
            icon={<Trophy className="w-5 h-5" />}
            title="No top performers"
            description="No data available for the selected metric and date range."
          />
        ) : (
          <div className="space-y-2">
            {topPerfs.map((p, i) => (
              <div
                key={p.employeeId}
                className="flex items-center justify-between py-2 px-3 rounded-xl hover:bg-surface-container-high/30 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <span className="text-sm font-medium text-on-surface">{p.employeeName}</span>
                </div>
                <span className="text-sm text-on-surface-variant">{metricValue(metric, p)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
});
