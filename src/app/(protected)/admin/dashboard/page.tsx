"use client";

import { Users, MapPin, Activity, Route, TrendingUp, Map } from "lucide-react";
import { useAdminDashboard, useAdminMap } from "@/hooks/queries/useDashboard";
import { KpiCard } from "@/components/admin/KpiCard";
import { ErrorBanner } from "@/components/ErrorBanner";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { PageHeader } from "@/components/ui";
import { formatDayLabel, formatNumber } from "@/lib/utils";
import dynamic from "next/dynamic";

const ActivityTrendChart = dynamic(
  () => import("@/components/charts/ActivityTrendChart").then((m) => m.ActivityTrendChart),
  { ssr: false, loading: () => <div className="h-[200px] animate-pulse bg-surface-container-high rounded-xl" /> },
);

const DistanceChart = dynamic(
  () => import("@/components/charts/DistanceChart").then((m) => m.DistanceChart),
  { ssr: false, loading: () => <div className="h-40 animate-pulse bg-surface-container-high rounded-xl" /> },
);

const FleetMap = dynamic(
  () => import("@/components/maps/FleetMap").then((m) => m.FleetMap),
  { ssr: false, loading: () => <div className="card h-72 animate-pulse" /> }
);

function DashboardOverview() {
  const { data, isLoading, error } = useAdminDashboard();
  if (isLoading) return <LoadingSkeleton variant="dashboard" />;
  if (error && !data) return <ErrorBanner error={error} />;

  const trend = (data?.sessionTrend ?? []).map((row) => {
    const day = formatDayLabel(row.date);
    return { day, label: day, checkIns: row.sessions, km: row.distance };
  });

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Total Sessions Today"
          value={formatNumber(data?.todaySessionCount ?? 0)}
          icon={<Activity className="w-5 h-5" />}
          accent="primary"
        />
        <KpiCard
          title="Active Employees"
          value={formatNumber(data?.activeEmployeesToday ?? 0)}
          icon={<Users className="w-5 h-5" />}
          accent="lime"
        />
        <KpiCard
          title="Distance Today"
          value={`${(data?.todayDistanceKm ?? 0).toFixed(1)} km`}
          icon={<Route className="w-5 h-5" />}
          accent="cyan"
        />
        <KpiCard
          title="Pending Expenses"
          value={formatNumber(data?.pendingExpenseCount ?? 0)}
          icon={<MapPin className="w-5 h-5" />}
          accent="purple"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-lexend font-bold text-base text-on-surface">Activity Trend</p>
              <p className="text-xs text-on-surface-variant mt-0.5">Check-ins over time</p>
            </div>
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10">
              <TrendingUp className="w-4 h-4 text-primary" />
            </div>
          </div>
          <ActivityTrendChart data={trend} />
        </div>
        <div className="card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-lexend font-bold text-base text-on-surface">Distance Covered</p>
              <p className="text-xs text-on-surface-variant mt-0.5">Last 7 days (km)</p>
            </div>
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-accent-cyan/10">
              <Route className="w-4 h-4 text-accent-cyan" />
            </div>
          </div>
          <DistanceChart data={trend} />
        </div>
      </div>
    </>
  );
}

function LiveFleet() {
  const { data: fleet = [], isLoading, error } = useAdminMap();
  const delayed = fleet.reduce((count, member) => count + Number(member.stale), 0);
  return (
    <div className="lg:col-span-2 card space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-lexend font-bold text-base text-on-surface">Live Fleet</p>
          <p className="text-xs text-on-surface-variant mt-0.5">
            {fleet.length - delayed} live · {delayed} delayed
          </p>
        </div>
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-accent-lime/10">
          <Map className="w-4 h-4 text-accent-lime" />
        </div>
      </div>
      {isLoading ? <LoadingSkeleton className="h-72" /> : error ? <ErrorBanner error={error} /> : (
        <FleetMap fleet={fleet} className="h-72 rounded-xl overflow-hidden" />
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" subtitle="Organisation overview" />
      <DashboardOverview />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <LiveFleet />
        <div className="card flex flex-col gap-4 min-h-0">
          <p className="font-lexend font-bold text-base text-on-surface">Live Activity</p>
          <p className="text-sm text-on-surface-variant py-6 text-center">No recent activity available.</p>
        </div>
      </div>
    </div>
  );
}
