import type { ReactNode } from 'react';
import { AdminMfaGuard } from '@/components/AdminMfaGuard';

export default function CrmLayout({ children }: { children: ReactNode }) {
  return <AdminMfaGuard>{children}</AdminMfaGuard>;
}
