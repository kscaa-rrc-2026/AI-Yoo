import { ReactNode, useEffect, useState } from 'react';
import { StaffRole } from '@docflow/shared-types';
import type {
  BottleneckReportRow,
  ClientResponsivenessRow,
  CompletionRateByEngagementTypeRow,
  OverdueItemRow,
  PendingClientNotificationsRow,
  StaffWorkloadRow,
} from '@docflow/shared-types';
import { useAuth } from '../lib/auth';
import { reportsApi, runDeadlineCheckNow } from '../lib/api';
import { PendingClientNotificationsPanel } from '../components/PendingClientNotificationsPanel';

interface ReportsState {
  completionRate: CompletionRateByEngagementTypeRow[];
  bottlenecks: BottleneckReportRow[];
  overdueItems: OverdueItemRow[];
  staffWorkload: StaffWorkloadRow[];
  clientResponsiveness: ClientResponsivenessRow[];
  pendingClientNotifications: PendingClientNotificationsRow[];
}

/** Section 5.3 — the five staff reports, plus the 5.1 pending-client-notifications safety net. */
export default function ReportsDashboard() {
  const { token, user } = useAuth();
  const [reports, setReports] = useState<ReportsState | null>(null);
  const [running, setRunning] = useState(false);

  const load = async () => {
    if (!token) return;
    const [completionRate, bottlenecks, overdueItems, staffWorkload, clientResponsiveness, pendingClientNotifications] =
      await Promise.all([
        reportsApi.completionRate(token),
        reportsApi.bottlenecks(token),
        reportsApi.overdueItems(token),
        reportsApi.staffWorkload(token),
        reportsApi.clientResponsiveness(token),
        reportsApi.pendingClientNotifications(token),
      ]);
    setReports({ completionRate, bottlenecks, overdueItems, staffWorkload, clientResponsiveness, pendingClientNotifications });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleRunDeadlineCheck = async () => {
    if (!token) return;
    setRunning(true);
    try {
      await runDeadlineCheckNow(token);
      await load();
    } finally {
      setRunning(false);
    }
  };

  if (!reports) return <div className="text-slate-400 text-sm">Loading reports…</div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-slate-900">Reports</h1>
        {user?.staffRole === StaffRole.ADMIN && (
          <button
            type="button"
            onClick={handleRunDeadlineCheck}
            disabled={running}
            className="text-xs rounded-md border border-slate-300 px-3 py-1.5 text-slate-600 disabled:opacity-50"
          >
            {running ? 'Running…' : 'Run deadline check now'}
          </button>
        )}
      </div>

      <PendingClientNotificationsPanel rows={reports.pendingClientNotifications} />

      <ReportSection title="Completion rate by engagement type" subtitle="Which engagement types chronically stall.">
        <Table
          columns={['Engagement type', 'Active engagements', 'Avg. completion %']}
          rows={reports.completionRate.map((r) => [r.engagementTypeName, r.activeEngagementCount, `${r.averageCompletionPercent}%`])}
        />
      </ReportSection>

      <ReportSection title="Bottleneck report" subtitle="Document types most often the last item pending.">
        <Table
          columns={['Document type', 'Times last pending', 'Currently pending']}
          rows={reports.bottlenecks.map((r) => [r.documentTypeName, r.timesLastPending, r.currentlyPendingCount])}
        />
      </ReportSection>

      <ReportSection title="Overdue items" subtitle="Every document_request past its engagement's due date, by staff.">
        <Table
          columns={['Engagement', 'Client', 'Document', 'Days overdue', 'Assigned to']}
          rows={reports.overdueItems.map((r) => [r.engagementTitle, r.clientName, r.documentTypeName, r.daysOverdue, r.assignedStaffName])}
        />
      </ReportSection>

      <ReportSection title="Staff workload" subtitle="Open document_requests per staff member.">
        <Table
          columns={['Staff', 'Open requests', 'Overdue', 'Active engagements']}
          rows={reports.staffWorkload.map((r) => [r.staffName, r.openDocumentRequestCount, r.overdueDocumentRequestCount, r.activeEngagementCount])}
        />
      </ReportSection>

      <ReportSection title="Client responsiveness" subtitle="Average days from request to submission, per client.">
        <Table
          columns={['Client', 'Avg. days to submit', 'Sample size']}
          rows={reports.clientResponsiveness.map((r) => [r.clientName, r.averageDaysToSubmit ?? '—', r.sampledRequestCount])}
        />
      </ReportSection>
    </div>
  );
}

function ReportSection({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <p className="text-xs text-slate-500 mb-3">{subtitle}</p>
      {children}
    </section>
  );
}

function Table({ columns, rows }: { columns: string[]; rows: (string | number)[][] }) {
  if (rows.length === 0) return <p className="text-sm text-slate-400">No data.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-slate-500 border-b border-slate-200">
            {columns.map((c) => (
              <th key={c} className="py-1.5 pr-4 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-slate-100 last:border-0">
              {row.map((cell, j) => (
                <td key={j} className="py-1.5 pr-4 text-slate-800">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
