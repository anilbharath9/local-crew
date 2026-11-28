export type ArrivalVerifyMethod = 'qr' | 'code' | 'manual_override';

export type VerifyArrivalRequest =
  | { method: 'qr'; qrToken: string }
  | { method: 'code'; arrivalCode: string }
  | {
      method: 'manual_override';
      confirmedIdentity: true;
      overrideReason: string;
    };

export type ArrivalVerifyResult = {
  id: string;
  status: string;
};
