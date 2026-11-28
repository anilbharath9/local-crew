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
