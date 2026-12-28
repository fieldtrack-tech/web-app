import {
  keepPreviousData,
  skipToken,
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { attendanceApi } from "@/lib/api/attendance";
import { adminApi } from "@/lib/api/admin";
import { sessionEventKeys } from "@/lib/api/admin-event-invalidation";
import { useAuthContext } from "@/contexts/AuthContext";
import { rememberBrowserShift } from "@/lib/browser-location";
import type { AttendanceSession, PaginatedResponse } from "@/types";

export const sessionKeys = {
  all: ["sessions"] as const,
  mine: (page: number, limit: number, status: string) => ["sessions", "mine", page, limit, status] as const,
  activeShift: (identityKey: string | null) => ["sessions", "active-shift", identityKey] as const,
  org: (page: number, limit: number, status: string) => ["sessions", "org", page, limit, status] as const,
  detail: (id: string) => ["sessions", "detail", id] as const,
  employeeHistory: (employeeId: string | null, page: number, limit: number) => ["sessions", "employee", employeeId, page, limit] as const,
};

export function useActiveShift({ poll = false } = {}) {
  const { identityKey, role } = useAuthContext();
  return useQuery({
    queryKey: sessionKeys.activeShift(identityKey),
    queryFn: ({ signal }) => attendanceApi.mySessions(1, 1, "active", signal),
    enabled: role === "EMPLOYEE",
    staleTime: 10_000,
    refetchInterval: poll ? 15_000 : false,
    refetchOnWindowFocus: true,
    meta: { suppressGlobalError: true },
  });
}

export function useMySessions(page = 1, limit = 50, status = "all") {
  return useQuery<PaginatedResponse<AttendanceSession>>({
    queryKey: sessionKeys.mine(page, limit, status),
    queryFn: ({ signal }) => attendanceApi.mySessions(page, limit, status, signal),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

export function useOrgSessions(page = 1, limit = 50, status = "all") {
  return useQuery<PaginatedResponse<AttendanceSession>>({
    queryKey: sessionKeys.org(page, limit, status),
    queryFn: ({ signal }) => attendanceApi.orgSessions(page, limit, status, signal),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

export function useEmployeeSessionHistory(employeeId: string | null, page = 1, limit = 50) {
  return useQuery<PaginatedResponse<AttendanceSession>>({
    queryKey: sessionKeys.employeeHistory(employeeId, page, limit),
    queryFn: employeeId ? ({ signal }) => attendanceApi.employeeHistory(employeeId, page, limit, signal) : skipToken,
    staleTime: 30_000,
    placeholderData: (previous, query) => query?.queryKey[2] === employeeId ? previous : undefined,
  });
}

export function useMySession(id: string) {
  const queryClient = useQueryClient();
  return useQuery<AttendanceSession>({
    queryKey: sessionKeys.detail(id),
    queryFn: ({ signal }) => attendanceApi.byId(id, signal),
    placeholderData: () => {
      const allPages = queryClient.getQueriesData<PaginatedResponse<AttendanceSession>>({
        queryKey: ["sessions", "mine"],
      });
      for (const [, page] of allPages) {
        const found = page?.data.find((s) => s.id === id);
        if (found) return found;
      }
    },
    staleTime: 30_000,
  });
}

export function useCheckIn() {
  const qc = useQueryClient();
  const { identityKey } = useAuthContext();
  return useMutation({
    mutationFn: attendanceApi.checkIn,
    retry: false,
    meta: { suppressGlobalError: true },
    onSuccess: async (session) => {
      await qc.cancelQueries({ queryKey: sessionKeys.activeShift(identityKey) });
      rememberBrowserShift(session.id);
      qc.setQueryData(sessionKeys.activeShift(identityKey), {
        success: true,
        data: [session],
        pagination: { page: 1, limit: 1, total: 1, totalPages: 1 },
      } satisfies PaginatedResponse<AttendanceSession>);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: sessionKeys.all });
      void qc.invalidateQueries({ queryKey: ["field", "my-report"] });
    },
  });
}

export function useCheckOut() {
  const qc = useQueryClient();
  const { identityKey } = useAuthContext();
  return useMutation({
    mutationFn: attendanceApi.checkOut,
    retry: false,
    meta: { suppressGlobalError: true },
    onSuccess: async () => {
      await qc.cancelQueries({ queryKey: sessionKeys.activeShift(identityKey) });
      rememberBrowserShift(null);
      qc.setQueryData(sessionKeys.activeShift(identityKey), {
        success: true,
        data: [],
        pagination: { page: 1, limit: 1, total: 0, totalPages: 0 },
      } satisfies PaginatedResponse<AttendanceSession>);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: sessionKeys.all });
      void qc.invalidateQueries({ queryKey: ["field", "my-report"] });
    },
  });
}

export function useForceCheckout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => adminApi.forceCheckout(employeeId),
    onSettled: () => {
      for (const queryKey of sessionEventKeys) void qc.invalidateQueries({ queryKey });
    },
  });
}
