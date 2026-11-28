'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AdminShell } from '@/components/AdminShell';
import { FunnelBars } from '@/components/FunnelBars';
import { IncidentBanner } from '@/components/IncidentBanner';
import { MetricTile } from '@/components/MetricTile';
import { apiClient } from '@/lib/api';

export default function DashboardPage() {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const dashboard = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => apiClient.admin.getDashboard(),
    refetchInterval: 30_000,
    retry: 1,
  });

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const metrics = dashboard.data;
  const fetchedAt = metrics?.fetched_at ?? new Date(0).toISOString();

  return (
    <AdminShell>
      <div className="stack">
        <div className="panel">
          <h1>Command Center</h1>
          <p className="muted">
            Live operational totals. Metrics refresh every 30s; tiles warn when data is older than 2
            minutes.
          </p>
        </div>

        {dashboard.isError ? (
          <p className="error">
            Could not load dashboard metrics. Confirm API reachability and admin MFA session.
          </p>
        ) : null}

        {metrics ? <IncidentBanner incidents={metrics.platform_incidents} /> : null}

        <div className="grid">
          <MetricTile
            label="Pending KYC"
            value={metrics?.pending_kyc_count ?? (dashboard.isLoading ? '…' : '—')}
            fetchedAt={fetchedAt}
            nowMs={nowMs}
            href="/partners"
          />
          <MetricTile
            label="Active leads"
            value={metrics?.active_leads_count ?? (dashboard.isLoading ? '…' : '—')}
            fetchedAt={fetchedAt}
            nowMs={nowMs}
            href="/leads"
          />
          <MetricTile
            label="Unassigned leads"
            value={metrics?.unassigned_leads_count ?? (dashboard.isLoading ? '…' : '—')}
            fetchedAt={fetchedAt}
            nowMs={nowMs}
            href="/leads"
          />
          <MetricTile
            label="Overdue callbacks"
            value={metrics?.overdue_callbacks_count ?? (dashboard.isLoading ? '…' : '—')}
            fetchedAt={fetchedAt}
            nowMs={nowMs}
            href="/leads"
          />
          <MetricTile
            label="Late bookings"
            value={metrics?.late_bookings_count ?? (dashboard.isLoading ? '…' : '—')}
            fetchedAt={fetchedAt}
            nowMs={nowMs}
            href="/bookings"
          />
          <MetricTile
            label="Open complaints"
            value={metrics?.open_complaints_count ?? (dashboard.isLoading ? '…' : '—')}
            fetchedAt={fetchedAt}
            nowMs={nowMs}
            href="/moderation"
          />
        </div>

        <div className="grid">
          <FunnelBars
            title="Service category funnel"
            buckets={metrics?.category_funnel ?? []}
            emptyLabel={dashboard.isLoading ? 'Loading…' : 'No active lead categories yet.'}
          />
          <FunnelBars
            title="City funnel"
            buckets={metrics?.city_funnel ?? []}
            emptyLabel={dashboard.isLoading ? 'Loading…' : 'No city breakdown yet.'}
          />
        </div>
      </div>
    </AdminShell>
  );
}
