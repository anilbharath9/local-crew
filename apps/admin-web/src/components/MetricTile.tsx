'use client';

import { FreshnessBadge } from './FreshnessBadge';

export function MetricTile({
  label,
  value,
  fetchedAt,
  nowMs,
  href,
}: {
  label: string;
  value: number | string;
  fetchedAt: string;
  nowMs?: number;
  href?: string;
}) {
  const body = (
    <>
      <span className="muted">{label}</span>
      <strong>{value}</strong>
      <FreshnessBadge fetchedAt={fetchedAt} nowMs={nowMs} />
    </>
  );

  if (href) {
    return (
      <a className="stat metric-tile" href={href}>
        {body}
      </a>
    );
  }

  return <div className="stat metric-tile">{body}</div>;
}
