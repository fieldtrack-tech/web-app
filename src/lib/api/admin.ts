import { apiGet, apiGetPaginated, apiPost } from "@/lib/api/client";
import { API } from "@/lib/api/endpoints";
import type { AuditLog, AttendanceSession, Employee, EmployeeProfileDetail, SearchResults } from "@/types";

export const adminApi = {
  employees: (page = 1, limit = 50, params: { search?: string; segment?: string } = {}, signal?: AbortSignal) =>
    apiGetPaginated<Employee>(API.listEmployees, {
      page: String(page),
      limit: String(limit),
      ...(params.search ? { search: params.search } : {}),
      ...(params.segment ? { segment: params.segment } : {}),
    }, signal),

  employee: (id: string, signal?: AbortSignal) => apiGet<Employee>(API.getEmployee(id), undefined, signal),

  employeeProfile: (id: string, signal?: AbortSignal) =>
    apiGet<EmployeeProfileDetail>(API.employeeProfile(id), undefined, signal),

  search: (q: string, signal?: AbortSignal) =>
    apiGet<SearchResults>(API.search, {
      q,
      limit: "10",
    }, signal),

  createEmployee: (payload: {
    name: string;
    employee_code?: string;
    user_id?: string;
    phone?: string;
  }) => apiPost<Employee>(API.createEmployee, payload),

  auditLogs: (limit = 50, before?: string, signal?: AbortSignal) =>
    apiGet<AuditLog[]>(API.auditLogs, {
      limit: String(limit),
      ...(before ? { before } : {}),
    }, signal),

  forceCheckout: (employeeId: string) =>
    apiPost<AttendanceSession>(API.forceCheckout, { employee_id: employeeId }),
};
