import type { PendingClientNotificationsRow } from '@docflow/shared-types';

interface PendingClientNotificationsPanelProps {
  rows: PendingClientNotificationsRow[];
}

/**
 * Section 5.1: "which clients are overdue and haven't opened their in-app reminders in the
 * last N days — the primary signal for staff to follow up with that client outside the system,
 * since the system itself cannot push anything to a client who isn't logged in." (Section 4.4
 * "real trade-off" callout — this panel is load-bearing, not a nice-to-have.)
 */
export function PendingClientNotificationsPanel({ rows }: PendingClientNotificationsPanelProps) {
  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <h2 className="text-sm font-semibold text-amber-900 mb-1">Pending client notifications</h2>
      <p className="text-xs text-amber-700 mb-3">
        Clients with overdue documents who haven't opened their reminders recently. Follow up outside the
        system — phone, in person, or however you normally reach them.
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-amber-800">No clients currently need a follow-up nudge.</p>
      ) : (
        <ul className="divide-y divide-amber-200">
          {rows.map((row) => (
            <li key={row.clientId} className="py-2 flex items-center justify-between text-sm">
              <div>
                <span className="font-medium text-amber-900">{row.clientName}</span>
                <span className="text-amber-700"> — {row.overdueDocumentCount} overdue document(s)</span>
              </div>
              <span className="text-xs text-amber-700">
                {row.daysSinceLastRead === null
                  ? 'Never opened a notification'
                  : `Last opened ${row.daysSinceLastRead}d ago`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
