export type CustomerLead = {
  id: string;
  status: string;
  categoryId: string;
  category?: { displayName?: string; slug?: string } | null;
  updatedAt?: string;
  submittedAt?: string | null;
};

export type BookingStatusEvent = {
  id: string;
  fromState?: string | null;
  toState: string;
  reason?: string | null;
  source: string;
  createdAt: string;
};

export type BookingPaymentStatus = {
  bookingId: string;
  paymentStatus: 'unpaid' | 'declared_paid' | 'payment_confirmed_by_gateway';
  confirmationLabel: 'declared_paid' | 'payment_confirmed_by_gateway' | null;
  paymentMethod: string | null;
  displayLabel: string;
  amountPaise: number | null;
  reconciledIndependently: boolean;
};

export type CustomerBooking = {
  id: string;
  status: string;
  categoryId: string;
  category?: { displayName?: string; slug?: string } | null;
  partnerSnapshot?: Record<string, unknown>;
  scheduledStart?: string | null;
  updatedAt?: string;
  statusEvents?: BookingStatusEvent[];
  paymentStatus?: BookingPaymentStatus;
};

export function paymentLabelCopy(payment?: BookingPaymentStatus | null): {
  title: string;
  detail: string;
} {
  if (!payment || payment.paymentStatus === 'unpaid') {
    return {
      title: 'Unpaid',
      detail: 'No payment recorded yet.',
    };
  }
  if (payment.paymentStatus === 'declared_paid') {
    return {
      title: 'Declared paid (cash / offline)',
      detail:
        'Partner-reported only — not gateway-confirmed and not independently reconciled.',
    };
  }
  return {
    title: 'Payment confirmed by gateway',
    detail: 'Verified through the payment gateway.',
  };
}
