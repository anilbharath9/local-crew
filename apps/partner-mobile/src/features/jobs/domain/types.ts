export type BookingState =
  | 'REQUESTED'
  | 'AWAITING_PARTNER'
  | 'PARTNER_ACCEPTED'
  | 'CONFIRMED'
  | 'ASSIGNED'
  | 'EN_ROUTE'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'SERVICE_MARKED_COMPLETE'
  | 'CUSTOMER_CONFIRMED'
  | 'DISPUTED'
  | 'REFUND_PENDING'
  | 'CLOSED'
  | 'DECLINED'
  | 'EXPIRED'
  | 'CANCELLED_BY_CUSTOMER'
  | 'CANCELLED_BY_PARTNER'
  | 'NO_SHOW'
  | 'REFUNDED'
  | 'ADMIN_CLOSED';

export type DeclaredPaymentMethod = 'cash' | 'upi_offline' | 'card_offline';

export type WorkSession = {
  id: string;
  bookingId: string;
  startTrigger: 'manual' | 'auto_consent';
  startedAt: string;
  endedAt?: string | null;
  durationSeconds?: number | null;
};

export type BookingPaymentStatus = {
  bookingId: string;
  paymentStatus: string;
  confirmationLabel: string | null;
  paymentMethod: string | null;
  displayLabel: string;
  amountPaise: number | null;
  reconciledIndependently: boolean;
};

export type PartnerBooking = {
  id: string;
  status: BookingState;
  agreedRatePaise: string;
  categoryId: string;
  category?: { id: string; slug?: string; name?: string } | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  completionProofUrls?: string[];
  workSessions?: WorkSession[];
  paymentStatus?: BookingPaymentStatus;
  updatedAt?: string;
  createdAt?: string;
};

/** Categories where EN_ROUTE is not applicable (home services). */
export const HOME_SERVICE_CATEGORY_SLUGS = new Set([
  'electrical',
  'plumbing',
  'cleaning',
  'paint_artists',
  'photographers',
  'interior_designers',
]);

export function enRouteApplicable(categorySlug?: string | null): boolean {
  if (!categorySlug) return true;
  return !HOME_SERVICE_CATEGORY_SLUGS.has(categorySlug);
}

export function openWorkSession(booking: PartnerBooking): WorkSession | null {
  const sessions = booking.workSessions ?? [];
  return sessions.find((s) => !s.endedAt) ?? null;
}

export function closedSessionsDurationSeconds(booking: PartnerBooking): number {
  return (booking.workSessions ?? []).reduce((sum, s) => {
    if (s.endedAt && typeof s.durationSeconds === 'number') {
      return sum + s.durationSeconds;
    }
    return sum;
  }, 0);
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function formatPaiseAsInr(paise: string | number): string {
  const n = typeof paise === 'string' ? Number(paise) : paise;
  if (!Number.isFinite(n)) return '—';
  return `₹${(n / 100).toFixed(0)}`;
}
