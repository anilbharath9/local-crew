'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { clearAdminSession } from '@/lib/session';

const NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/leads', label: 'Leads' },
  { href: '/bookings', label: 'Bookings' },
  { href: '/partners', label: 'Partners' },
  { href: '/moderation', label: 'Moderation' },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  function logout() {
    clearAdminSession();
    router.replace('/auth/login');
  }

  return (
    <div className="shell">
      <header className="topbar">
        <Link href="/dashboard" className="brand">
          Local Crew Admin
        </Link>
        <nav className="nav" aria-label="Admin">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname.startsWith(item.href) ? 'page' : undefined}
            >
              {item.label}
            </Link>
          ))}
          <button type="button" className="ghost" onClick={logout}>
            Sign out
          </button>
        </nav>
      </header>
      {children}
    </div>
  );
}
