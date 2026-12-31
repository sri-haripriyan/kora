import { useCallback, useEffect, useState } from 'react';
import {
  ShieldAlert,
  Activity,
  Users,
  Flag,
  Ban,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { Navbar } from '@/components/layout/navbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { api, ApiError, type AdminReportItem } from '@/services/api';

export function AdminPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [overview, setOverview] = useState<{
    totalSessions: number;
    activeSessions: number;
    searchingText: number;
    searchingVideo: number;
    onlineUsers: number;
    pendingReports: number;
    totalReports: number;
    bannedUsers: number;
    ephemeralStorageNotice?: string;
  } | null>(null);
  const [reports, setReports] = useState<AdminReportItem[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, repRes] = await Promise.all([
        api.admin.getOverview(),
        api.admin.listReports(
          statusFilter === 'ALL' ? undefined : statusFilter,
        ),
      ]);
      setOverview(ovRes.overview);
      setReports(repRes.reports);
      setForbidden(false);
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 401 || err.status === 403)
      ) {
        setForbidden(true);
      } else {
        toast({
          title: 'Failed to load admin data',
          description: err instanceof Error ? err.message : 'Unexpected error',
          variant: 'error',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUpdateReport = async (
    reportId: string,
    status: 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED',
  ) => {
    try {
      await api.admin.updateReport(reportId, { status });
      toast({
        title: 'Report updated',
        description: `Status set to ${status}`,
        variant: 'success',
      });
      await loadData();
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  };

  const handleToggleBan = async (userId: string, currentlyBanned: boolean) => {
    try {
      await api.admin.moderateUser(userId, {
        status: currentlyBanned ? 'ACTIVE' : 'BANNED',
        reason: currentlyBanned
          ? 'Unbanned by moderator'
          : 'Violated community guidelines',
      });
      toast({
        title: currentlyBanned ? 'User unbanned' : 'User banned (temporary TTL)',
        variant: 'success',
      });
      await loadData();
    } catch (err) {
      toast({
        title: 'Moderation action failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              Moderation & Admin Dashboard
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Ephemeral moderation queue backed by Render Key Value (Valkey/Redis).
            </p>
          </div>
          {!forbidden && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadData()}
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          )}
        </div>

        {overview?.ephemeralStorageNotice && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300">
            {overview.ephemeralStorageNotice}
          </div>
        )}

        {forbidden ? (
          <Card className="mt-8">
            <CardContent className="flex flex-col items-center py-12 text-center">
              <ShieldAlert className="h-12 w-12 text-rose-400" />
              <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
                Moderator Authorization Required
              </h2>
              <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
                Your current session does not have MODERATOR or ADMIN role
                permissions on the server.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Active / Total Sessions
                    </span>
                    <Activity className="h-4 w-4 text-[var(--accent-secondary)]" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
                    {overview?.activeSessions ?? 0}{' '}
                    <span className="text-sm font-normal text-[var(--text-muted)]">
                      / {overview?.totalSessions ?? 0}
                    </span>
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Searching Queue
                    </span>
                    <Users className="h-4 w-4 text-indigo-400" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
                    {(overview?.searchingText ?? 0) +
                      (overview?.searchingVideo ?? 0)}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Pending Reports
                    </span>
                    <Flag className="h-4 w-4 text-amber-400" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
                    {overview?.pendingReports ?? 0}{' '}
                    <span className="text-sm font-normal text-[var(--text-muted)]">
                      / {overview?.totalReports ?? 0} total
                    </span>
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Temporary Bans
                    </span>
                    <Ban className="h-4 w-4 text-rose-400" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
                    {overview?.bannedUsers ?? 0}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card className="mt-8">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle>Moderation Reports</CardTitle>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'ALL',
                    'PENDING',
                    'UNDER_REVIEW',
                    'RESOLVED',
                    'DISMISSED',
                  ].map((st) => (
                    <Button
                      key={st}
                      size="sm"
                      variant={statusFilter === st ? 'primary' : 'secondary'}
                      onClick={() => setStatusFilter(st)}
                    >
                      {st}
                    </Button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {reports.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
                    No reports matching this filter.
                  </p>
                ) : (
                  reports.map((report) => {
                    const isBanned = report.reportedUser.status === 'BANNED';
                    return (
                      <div
                        key={report.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="danger">{report.reason}</Badge>
                              <Badge variant="default">
                                {report.session.mode}
                              </Badge>
                              <Badge
                                variant={
                                  report.status === 'PENDING'
                                    ? 'warning'
                                    : report.status === 'RESOLVED'
                                      ? 'success'
                                      : 'default'
                                }
                              >
                                {report.status}
                              </Badge>
                            </div>
                            <p className="mt-2 text-sm text-[var(--text-primary)]">
                              Reported user:{' '}
                              <strong>{report.reportedUser.displayName}</strong>{' '}
                              <span className="text-xs text-[var(--text-muted)]">
                                ({report.reportedUser.status})
                              </span>
                            </p>
                            {report.description && (
                              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                                Note: {report.description}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                void handleUpdateReport(report.id, 'RESOLVED')
                              }
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Resolve
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                void handleUpdateReport(report.id, 'DISMISSED')
                              }
                            >
                              Dismiss
                            </Button>
                            <Button
                              size="sm"
                              variant={isBanned ? 'secondary' : 'danger'}
                              onClick={() =>
                                void handleToggleBan(
                                  report.reportedUser.id,
                                  isBanned,
                                )
                              }
                            >
                              <Ban className="h-3.5 w-3.5" />
                              {isBanned ? 'Unban' : 'Ban User'}
                            </Button>
                          </div>
                        </div>

                        {report.evidenceMessages &&
                          report.evidenceMessages.length > 0 && (
                            <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3">
                              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                                Recent Message Evidence
                              </p>
                              <div className="max-h-36 space-y-1 overflow-y-auto text-xs">
                                {report.evidenceMessages.map((m) => (
                                  <div
                                    key={m.id}
                                    className="text-[var(--text-secondary)]"
                                  >
                                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                      {m.senderId.slice(-6)}:
                                    </span>{' '}
                                    {m.text}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
