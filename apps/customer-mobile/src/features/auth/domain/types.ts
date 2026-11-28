export type AuthUser = {
  id: string;
  phoneE164: string;
  role: string;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: string;
};

export type VerifyOtpResponse = {
  user: AuthUser;
  tokens: AuthTokens;
};

export type RefreshTokenResponse = {
  tokens: AuthTokens;
};

export type ApiErrorBody = {
  code?: string;
  message?: string;
  correlationId?: string;
};

/** Intent captured before progressive OTP; resumed after sign-in (Req 3.2). */
export type PendingAuthAction =
  | {
      type: 'create_lead';
      categoryId: string;
      categorySlug: string;
      categoryName: string;
      listingId?: string;
      partnerDisplayName?: string;
    }
  | {
      type: 'request_callback';
      listingId: string;
      partnerId: string;
      partnerDisplayName: string;
      categorySlug?: string;
    }
  | {
      type: 'direct_call';
      listingId: string;
      partnerId: string;
      partnerDisplayName: string;
      categorySlug?: string;
    }
  | {
      type: 'make_booking';
      listingId: string;
      partnerId: string;
      partnerDisplayName: string;
      categoryId: string;
      categorySlug: string;
      categoryName: string;
      pricingLabel?: string | null;
    };
