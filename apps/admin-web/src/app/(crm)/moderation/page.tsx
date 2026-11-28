'use client';

import { AdminShell } from '@/components/AdminShell';

export default function ModerationPage() {
  return (
    <AdminShell>
      <div className="panel stack">
        <h1>Moderation</h1>
        <p className="muted">Review queues and enforcement actions will be wired in later tasks.</p>
      </div>
    </AdminShell>
  );
}
