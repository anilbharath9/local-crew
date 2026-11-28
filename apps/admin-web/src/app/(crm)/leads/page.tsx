'use client';

import { AdminShell } from '@/components/AdminShell';

export default function LeadsPage() {
  return (
    <AdminShell>
      <div className="panel stack">
        <h1>Leads</h1>
        <p className="muted">Lead list and detail views will connect to admin lead APIs in later tasks.</p>
      </div>
    </AdminShell>
  );
}
