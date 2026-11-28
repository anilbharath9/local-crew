import { useEffect, useState } from 'react';

export function useSlaCountdown(expiresAt: string | null | undefined): {
  label: string;
  expired: boolean;
  secondsRemaining: number | null;
} {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  if (!expiresAt) {
    return { label: 'No SLA', expired: false, secondsRemaining: null };
  }

  const secondsRemaining = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
  const expired = secondsRemaining <= 0;
  if (expired) {
    return { label: 'SLA expired', expired: true, secondsRemaining: 0 };
  }

  const hours = Math.floor(secondsRemaining / 3600);
  const minutes = Math.floor((secondsRemaining % 3600) / 60);
  const seconds = secondsRemaining % 60;
  const label =
    hours > 0
      ? `${hours}h ${minutes}m`
      : minutes > 0
        ? `${minutes}m ${seconds.toString().padStart(2, '0')}s`
        : `${seconds}s`;

  return { label: `SLA ${label}`, expired: false, secondsRemaining };
}
