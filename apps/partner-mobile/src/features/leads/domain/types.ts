export type PartnerLeadFeedItem = {
  id: string;
  status: string;
  categoryId: string;
  categoryName: string | null;
  requirementSummary: string;
  routedAt: string;
  expiresAt: string | null;
  slaSecondsRemaining: number | null;
  customer: {
    displayName: string;
    phoneMasked: string | null;
  };
};

export type PartnerLeadDetail = PartnerLeadFeedItem & {
  answers: Record<string, unknown>;
  attachments: unknown[];
  submittedAt: string | null;
  correlationId: string;
};

export type LeadResponseType = 'accept' | 'decline' | 'quote' | 'alternate_slot';

export type LeadRoutedSocketPayload = {
  leadId: string;
  categoryId: string;
  partnerId: string;
  correlationId: string;
};
