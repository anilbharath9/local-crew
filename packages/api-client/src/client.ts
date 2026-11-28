import { apiFetch } from './http';
import type {
  AdminDashboardMetrics,
  AdminMfaSetupResponse,
  AdminMfaVerifyResponse,
  ApiClientConfig,
  VerifyOtpResponse,
} from './types';

/**
 * Phase 1 typed fetch wrappers over the Local Crew REST API (Task 93).
 * Full OpenAPI generation can replace these later.
 */
export function createApiClient(config: ApiClientConfig) {
  const request = <T>(path: string, init?: RequestInit) => apiFetch<T>(config, path, init);

  return {
    config,

    auth: {
      requestOtp(phone: string) {
        return request<{ success: boolean; message: string }>('/v1/auth/otp/request', {
          method: 'POST',
          body: JSON.stringify({ phone }),
        });
      },

      verifyOtp(input: {
        phone: string;
        otp: string;
        deviceFingerprint: string;
        platform: 'android' | 'ios' | 'web';
      }) {
        return request<VerifyOtpResponse>('/v1/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify(input),
        });
      },

      refresh(refreshToken: string) {
        return request<{ tokens: VerifyOtpResponse['tokens'] }>('/v1/auth/token/refresh', {
          method: 'POST',
          body: JSON.stringify({ refreshToken }),
        });
      },

      setupAdminMfa() {
        return request<AdminMfaSetupResponse>('/v1/auth/admin/mfa/setup', {
          method: 'POST',
          body: JSON.stringify({}),
        });
      },

      verifyAdminMfa(code: string) {
        return request<AdminMfaVerifyResponse>('/v1/auth/admin/mfa/verify', {
          method: 'POST',
          body: JSON.stringify({ code }),
        });
      },
    },

    admin: {
      getDashboard() {
        return request<AdminDashboardMetrics>('/v1/admin/dashboard');
      },
    },

    health: {
      get() {
        return request<{ status: string }>('/v1/health');
      },
    },
  };
}

export type LocalCrewApiClient = ReturnType<typeof createApiClient>;
