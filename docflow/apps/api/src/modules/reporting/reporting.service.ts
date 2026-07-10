import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * Part D — staff reporting (spec 5.3) computed with real SQL over the integrated
 * schema (Parts B + C tables), plus the "pending client notifications" safety-net
 * panel (spec 5.1) which joins Part D's own notifications read-state.
 */
@Injectable()
export class ReportingService {
  constructor(private readonly ds: DataSource) {}

  async completionRateByEngagementType() {
    const rows = await this.ds.query(`
      WITH per_eng AS (
        SELECT e.id, e.engagement_type_id,
          COUNT(*) FILTER (WHERE ec.mandatory AND ec.disposition = 'required') AS total_mand,
          COUNT(*) FILTER (WHERE ec.mandatory AND ec.disposition = 'required' AND dr.status = 'verified') AS verified_mand
        FROM engagements e
        JOIN engagement_checklists ec ON ec.engagement_id = e.id
        LEFT JOIN document_requests dr ON dr.id = ec.document_request_id
        GROUP BY e.id, e.engagement_type_id
      )
      SELECT et.id AS engagement_type_id, et.name AS engagement_type_name,
        COUNT(pe.id)::int AS engagement_count,
        COALESCE(ROUND(AVG(CASE WHEN pe.total_mand = 0 THEN 100
              ELSE 100.0 * pe.verified_mand / pe.total_mand END)), 0)::int AS average_completion_percent
      FROM engagement_types et
      LEFT JOIN per_eng pe ON pe.engagement_type_id = et.id
      GROUP BY et.id, et.name
      ORDER BY et.name`);
    return rows.map((r: Record<string, unknown>) => ({
      engagementTypeId: r.engagement_type_id,
      engagementTypeName: r.engagement_type_name,
      engagementCount: r.engagement_count,
      averageCompletionPercent: Number(r.average_completion_percent),
    }));
  }

  async bottleneckReport() {
    const rows = await this.ds.query(`
      SELECT dt.id AS document_type_id, dt.name AS document_type_name,
        COUNT(dr.id) FILTER (WHERE dr.status IN ('pending','rejected'))::int AS currently_pending_count
      FROM document_types dt
      LEFT JOIN document_requests dr ON dr.document_type_id = dt.id
      GROUP BY dt.id, dt.name
      HAVING COUNT(dr.id) FILTER (WHERE dr.status IN ('pending','rejected')) > 0
      ORDER BY currently_pending_count DESC`);
    return rows.map((r: Record<string, unknown>) => ({
      documentTypeId: r.document_type_id,
      documentTypeName: r.document_type_name,
      currentlyPendingCount: r.currently_pending_count,
    }));
  }

  async overdueItems() {
    const rows = await this.ds.query(`
      SELECT dr.id AS request_id, dr.engagement_id, e.name AS engagement_name,
        c.display_name AS client_name, dt.name AS document_type_name,
        e.assigned_staff_id, GREATEST(0, DATE_PART('day', now() - e.due_date))::int AS days_overdue
      FROM document_requests dr
      JOIN engagements e ON e.id = dr.engagement_id
      JOIN clients c ON c.id = dr.client_id
      JOIN document_types dt ON dt.id = dr.document_type_id
      WHERE e.due_date < now() AND dr.status IN ('pending','submitted','rejected')
      ORDER BY days_overdue DESC`);
    return rows.map((r: Record<string, unknown>) => ({
      requestId: r.request_id,
      engagementId: r.engagement_id,
      engagementName: r.engagement_name,
      clientName: r.client_name,
      documentTypeName: r.document_type_name,
      assignedStaffId: r.assigned_staff_id ?? null,
      daysOverdue: r.days_overdue,
    }));
  }

  async staffWorkload() {
    const rows = await this.ds.query(`
      SELECT u.id AS staff_id, u.full_name AS staff_name,
        COUNT(dr.id) FILTER (WHERE dr.status IN ('pending','submitted','rejected'))::int AS open_requests,
        COUNT(DISTINCT e.id) FILTER (WHERE e.status <> 'completed')::int AS active_engagements
      FROM users u
      LEFT JOIN engagements e ON e.assigned_staff_id = u.id
      LEFT JOIN document_requests dr ON dr.engagement_id = e.id
      WHERE u.user_type = 'staff'
      GROUP BY u.id, u.full_name
      ORDER BY open_requests DESC`);
    return rows.map((r: Record<string, unknown>) => ({
      staffId: r.staff_id,
      staffName: r.staff_name,
      openRequests: r.open_requests,
      activeEngagements: r.active_engagements,
    }));
  }

  async clientResponsiveness() {
    const rows = await this.ds.query(`
      SELECT c.id AS client_id, c.display_name AS client_name,
        ROUND(AVG(DATE_PART('day', dr.received_at - dr.requested_at))
              FILTER (WHERE dr.received_at IS NOT NULL)::numeric, 1) AS avg_days,
        COUNT(dr.id) FILTER (WHERE dr.received_at IS NOT NULL)::int AS received_count
      FROM clients c
      LEFT JOIN document_requests dr ON dr.client_id = c.id
      GROUP BY c.id, c.display_name
      ORDER BY c.display_name`);
    return rows.map((r: Record<string, unknown>) => ({
      clientId: r.client_id,
      clientName: r.client_name,
      averageDaysToSubmit: r.avg_days === null ? null : Number(r.avg_days),
      receivedCount: r.received_count,
    }));
  }

  async pendingClientNotificationsPanel(staleDays = 3) {
    const rows = await this.ds.query(`
      SELECT c.id AS client_id, c.display_name AS client_name, u.id AS contact_user_id,
        MAX(nr.read_at) AS last_read_at, COUNT(DISTINCT dr.id)::int AS overdue_count
      FROM clients c
      JOIN engagements e ON e.client_id = c.id AND e.due_date < now()
      JOIN document_requests dr ON dr.engagement_id = e.id AND dr.status IN ('pending','rejected')
      LEFT JOIN users u ON u.client_id = c.id AND u.role = 'client_primary' AND u.is_active
      LEFT JOIN notifications nr ON nr.recipient_user_id = u.id AND nr.is_read = true
      GROUP BY c.id, c.display_name, u.id`);
    const now = Date.now();
    return rows
      .map((r: Record<string, unknown>) => {
        const last = r.last_read_at ? new Date(r.last_read_at as string).getTime() : null;
        const daysSinceLastRead = last === null ? null : Math.floor((now - last) / 86400000);
        return {
          clientId: r.client_id,
          clientName: r.client_name,
          contactUserId: r.contact_user_id ?? null,
          overdueCount: r.overdue_count,
          daysSinceLastRead,
        };
      })
      .filter((r: { daysSinceLastRead: number | null }) => r.daysSinceLastRead === null || r.daysSinceLastRead >= staleDays);
  }
}
