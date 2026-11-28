'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { isAdminRole, readAdminSession } from '@/lib/session';

/**
 * Client-side Admin MFA gate (Req 2.5 / Task 93).
 * Redirects admins without `mfa_verified` to `/auth/mfa`.
 */
export function AdminMfaGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const session = readAdminSession();
    const onAuthRoute = pathname.startsWith('/auth');

    if (!session.accessToken) {
      if (!onAuthRoute) {
        router.replace('/auth/login');
        return;
      }
      setReady(true);
      return;
    }

    if (!isAdminRole(session.role)) {
      router.replace('/auth/login');
      return;
    }

    if (!session.mfaVerified && pathname !== '/auth/mfa') {
      router.replace('/auth/mfa');
      return;
    }

    if (session.mfaVerified && onAuthRoute) {
      router.replace('/dashboard');
      return;
    }

    setReady(true);
  }, [pathname, router]);

  if (!ready) {
    return (
      <div className="shell">
        <p className="muted">Checking admin session…</p>
      </div>
    );
  }

  return <>{children}</>;
}
