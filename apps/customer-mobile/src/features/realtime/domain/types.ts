export type LeadStatusChangedPayload = {
  leadId: string;
  customerId: string;
  fromState: string;
  toState: string;
  correlationId: string;
};

export type BookingStatusChangedPayload = {
  bookingId: string;
  customerId: string;
  partnerId: string;
  fromState: string;
  toState: string;
  correlationId: string;
};

export type ToastMessage = {
  id: string;
  title: string;
  body: string;
};
