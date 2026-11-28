'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { isAdminRole, readAdminSession } from '@/lib/session';

/** Soft gate for /auth/* — send verified admins to CRM; require token for MFA. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const session = readAdminSession();

    if (session.accessToken && isAdminRole(session.role) && session.mfaVerified) {
      router.replace('/dashboard');
      return;
    }

    if (pathname === '/auth/mfa' && !session.accessToken) {
      router.replace('/auth/login');
      return;
    }

    setReady(true);
  }, [pathname, router]);

  if (!ready) {
    return (
      <div className="shell">
        <p className="muted">Loading…</p>
      </div>
    );
  }

  return <>{children}</>;
}
