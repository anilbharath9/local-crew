'use client';

import type { FunnelBucket } from '@localcrew/api-client';

export function FunnelBars({
  title,
  buckets,
  emptyLabel,
}: {
  title: string;
  buckets: FunnelBucket[];
  emptyLabel: string;
}) {
  const max = Math.max(1, ...buckets.map((b) => b.count));

  return (
    <div className="panel stack">
      <h2>{title}</h2>
      {buckets.length === 0 ? (
        <p className="muted">{emptyLabel}</p>
      ) : (
        <ul className="funnel-list">
          {buckets.map((bucket) => (
            <li key={bucket.key} className="funnel-row">
              <div className="funnel-meta">
                <span>{bucket.label}</span>
                <span className="muted">{bucket.count}</span>
              </div>
              <div className="funnel-track" aria-hidden>
                <div
                  className="funnel-fill"
                  style={{ width: `${Math.round((bucket.count / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
