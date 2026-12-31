import type {
  AdminUpdateReportInput,
  AdminUserModerationInput,
  AgeEligibilityInput,
  CommunityStatsDto,
  SessionUserDto,
} from '@/shared';
import { API_URL } from '@/lib/env';

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}/api${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errObj = data['error'] as Record<string, unknown> | undefined;
    throw new ApiError(
      typeof errObj?.['code'] === 'string' ? errObj['code'] : 'API_ERROR',
      typeof errObj?.['message'] === 'string'
        ? errObj['message']
        : `Request failed with status ${res.status}`,
      res.status,
    );
  }

  return data as T;
}

export const api = {
  getMe: () => request<{ ok: true; user: SessionUserDto | null }>('/auth/me'),

  createGuest: () =>
    request<{ ok: true; user: SessionUserDto }>('/auth/guest', {
      method: 'POST',
    }),

  confirmAgeEligibility: (body: AgeEligibilityInput) =>
    request<{ ok: true; user: SessionUserDto }>('/auth/age-eligibility', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getStats: () =>
    request<{
      ok: true;
      stats: CommunityStatsDto;
    }>('/stats'),

  admin: {
    getOverview: () =>
      request<{
        ok: true;
        overview: {
          totalSessions: number;
          activeSessions: number;
          searchingText: number;
          searchingVideo: number;
          onlineUsers: number;
          pendingReports: number;
          totalReports: number;
          bannedUsers: number;
          ephemeralStorageNotice?: string;
        };
      }>('/admin/overview'),

    listReports: (status?: string) =>
      request<{ ok: true; reports: AdminReportItem[] }>(
        `/admin/reports${status ? `?status=${encodeURIComponent(status)}` : ''}`,
      ),

    updateReport: (reportId: string, body: AdminUpdateReportInput) =>
      request<{ ok: true; report: unknown }>(`/admin/reports/${reportId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),

    moderateUser: (userId: string, body: AdminUserModerationInput) =>
      request<{ ok: true; user: unknown }>(`/admin/users/${userId}/moderation`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),

    listAuditLogs: () =>
      request<{ ok: true; logs: AdminAuditLogItem[] }>('/admin/audit-logs'),
  },
};

export interface AdminReportItem {
  id: string;
  reason: string;
  description: string | null;
  status: string;
  moderatorNotes: string | null;
  createdAt: string;
  reviewedAt: string | null;
  evidenceMessages: Array<{
    id: string;
    senderId: string;
    text: string;
    timestamp: string;
  }> | null;
  reporter: { id: string; displayName: string; status: string };
  reportedUser: {
    id: string;
    displayName: string;
    status: string;
  };
  session: {
    id: string;
    mode: string;
  };
}

export interface AdminAuditLogItem {
  action: string;
  details: Record<string, unknown> | null;
  createdAt: string;
  actorId: string;
  targetUserId: string;
}
