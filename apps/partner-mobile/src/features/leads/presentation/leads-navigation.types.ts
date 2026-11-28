export type LeadsStackParamList = {
  LeadFeed: undefined;
  LeadDetail: { leadId: string };
  Chat: {
    leadId?: string;
    bookingId?: string;
    partnerId?: string;
    title?: string;
  };
};
