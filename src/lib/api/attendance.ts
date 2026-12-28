import { apiGet, apiGetPaginated, apiPost } from "@/lib/api/client";
import { API } from "@/lib/api/endpoints";
import type { AttendanceSession } from "@/types";
import type { CameraCheckIn } from "./field-operations";

export const attendanceApi = {
  checkIn: (body: CameraCheckIn) => apiPost<AttendanceSession>("/attendance/check-in", body),

  checkOut: () => apiPost<AttendanceSession>("/attendance/check-out", {}),

  mySessions: (page = 1, limit = 50, status = "all", signal?: AbortSignal) =>
    apiGetPaginated<AttendanceSession>(API.sessions, {
      page: String(page),
      limit: String(limit),
      status,
    }, signal),

  orgSessions: (page = 1, limit = 50, status?: string, signal?: AbortSignal) =>
    apiGetPaginated<AttendanceSession>(API.adminSessions, {
      page: String(page),
      limit: String(limit),
      ...(status && status !== "all" ? { status } : {}),
    }, signal),

  employeeHistory: (employeeId: string, page = 1, limit = 50, signal?: AbortSignal) =>
    apiGetPaginated<AttendanceSession>(API.adminSessions, {
      employee_id: employeeId,
      page: String(page),
      limit: String(limit),
    }, signal),

  byId: (id: string, signal?: AbortSignal) => apiGet<AttendanceSession>(API.sessionById(id), undefined, signal),
};
