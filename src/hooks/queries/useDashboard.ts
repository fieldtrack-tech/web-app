"use client";

import { useQuery } from "@tanstack/react-query";
import { analyticsApi } from "@/lib/api/analytics";
import { useAuthContext } from "@/contexts/AuthContext";
import type { AdminDashboardData, EmployeeMapMarker } from "@/types";

const LIVE_FIX_MAX_AGE_MS = 60_000;

export type LiveFleetMember = EmployeeMapMarker & { stale: boolean };

export function useAdminMap(employeeId?: string) {
  const { identityKey, role } = useAuthContext();
  return useQuery({
    queryKey: ["adminMap", identityKey, employeeId],
    queryFn: async ({ signal }) => {
      const markers = await analyticsApi.adminMap(employeeId, signal);
      const now = Date.now();
      const fleet: LiveFleetMember[] = [];
      for (const marker of markers) {
        if (marker.status !== "ACTIVE") continue;
        fleet.push({ ...marker, stale: now - Date.parse(marker.recordedAt) >= LIVE_FIX_MAX_AGE_MS });
      }
      return fleet;
    },
    enabled: role === "ADMIN",
    staleTime: 8_000,
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
    meta: { suppressGlobalError: true },
  });
}

export function useAdminDashboard() {
  return useQuery<AdminDashboardData>({
    queryKey: ["adminDashboard"],
    queryFn: ({ signal }) => analyticsApi.adminDashboard(signal),
    staleTime: 60_000,
  });
}
