export type JobsStackParamList = {
  JobsList: undefined;
  ActiveJob: { bookingId: string };
  ArrivalVerify: { bookingId: string };
  CompletionProof: { bookingId: string };
  DeclarePayment: { bookingId: string };
  Chat: {
    leadId?: string;
    bookingId?: string;
    partnerId?: string;
    title?: string;
  };
};
