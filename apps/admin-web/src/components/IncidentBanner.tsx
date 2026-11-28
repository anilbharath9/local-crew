'use client';

import type { PlatformIncident } from '@localcrew/api-client';

export function IncidentBanner({ incidents }: { incidents: PlatformIncident[] }) {
  if (!incidents.length) return null;

  return (
    <div className="incident-stack" role="status" aria-live="polite">
      {incidents.map((incident) => (
        <div
          key={incident.id}
          className={`incident-banner severity-${incident.severity}`}
        >
          <strong>{incident.title}</strong>
          <span>{incident.message}</span>
        </div>
      ))}
    </div>
  );
}
