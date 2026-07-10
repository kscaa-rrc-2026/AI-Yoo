import type { NotificationApiClient } from '@docflow/notification-ui';
import type {
  AuthUser,
  BottleneckReportRow,
  ClientResponsivenessRow,
  CompletionRateByEngagementTypeRow,
  Notification,
  OverdueItemRow,
  PendingClientNotificationsRow,
  StaffWorkloadRow,
} from '@docflow/shared-types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';

async function request<T>(path: string, token: string | null, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status} ${res.statusText}: ${body}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export async function login(email: string): Promise<{ accessToken: string; user: AuthUser }> {
  return request('/auth/login', null, { method: 'POST', body: JSON.stringify({ email }) });
}

export async function listMockUsers() {
  return request<{ email: string; displayName: string; userType: string }[]>(
    '/auth/dev/list-mock-users',
    null,
    { method: 'POST' },
  );
}

export const reportsApi = {
  completionRate: (token: string) =>
    request<CompletionRateByEngagementTypeRow[]>('/reports/completion-rate-by-engagement-type', token),
  bottlenecks: (token: string) => request<BottleneckReportRow[]>('/reports/bottlenecks', token),
  overdueItems: (token: string) => request<OverdueItemRow[]>('/reports/overdue-items', token),
  staffWorkload: (token: string) => request<StaffWorkloadRow[]>('/reports/staff-workload', token),
  clientResponsiveness: (token: string) =>
    request<ClientResponsivenessRow[]>('/reports/client-responsiveness', token),
  pendingClientNotifications: (token: string) =>
    request<PendingClientNotificationsRow[]>('/reports/pending-client-notifications', token),
};

export function runDeadlineCheckNow(token: string) {
  return request('/notifications/dev/run-deadline-check', token, { method: 'POST' });
}

export function buildNotificationClient(token: string): NotificationApiClient {
  return {
    list: async ({ page, pageSize }) =>
      request<{ data: Notification[]; total: number }>(`/notifications?page=${page}&pageSize=${pageSize}`, token),
    unreadCount: async () => (await request<{ count: number }>('/notifications/unread-count', token)).count,
    markRead: (id) => request(`/notifications/${id}/read`, token, { method: 'POST' }),
    markAllRead: () => request('/notifications/read-all', token, { method: 'POST' }),
  };
}
