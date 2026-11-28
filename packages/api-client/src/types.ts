export type ApiErrorBody = {
  code?: string;
  message?: string;
  correlationId?: string;
};

export type AuthUser = {
  id: string;
  phoneE164: string;
  role: string;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType?: string;
  /** Present on verify responses when the backend includes MFA state. */
  mfaVerified?: boolean;
};

export type VerifyOtpResponse = {
  user: AuthUser;
  tokens: AuthTokens;
};

export type AdminMfaSetupResponse = {
  secret: string;
  otpauthUrl: string;
};

export type AdminMfaVerifyResponse = {
  mfaVerified: boolean;
  sessionId?: string;
};

export type ApiClientConfig = {
  baseUrl: string;
  /** Return the current bearer token, if any. */
  getAccessToken?: () => string | null | Promise<string | null>;
  /** Optional hook when the API returns 401. */
  onUnauthorized?: () => void;
};

export type FunnelBucket = {
  key: string;
  label: string;
  count: number;
};

export type PlatformIncident = {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  active: boolean;
};

/** `GET /v1/admin/dashboard` (Task 94 Command Center). */
export type AdminDashboardMetrics = {
  pending_kyc_count: number;
  active_leads_count: number;
  unassigned_leads_count: number;
  overdue_callbacks_count: number;
  late_bookings_count: number;
  open_complaints_count: number;
  active_bookings_count: number;
  category_funnel: FunnelBucket[];
  city_funnel: FunnelBucket[];
  platform_incidents: PlatformIncident[];
  fetched_at: string;
};
