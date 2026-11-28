'use client';

import { createApiClient } from '@localcrew/api-client';
import { clearAdminSession, readAdminSession } from './session';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ?? 'http://localhost:3000';

export const apiClient = createApiClient({
  baseUrl: API_BASE_URL,
  getAccessToken: () => readAdminSession().accessToken,
  onUnauthorized: () => {
    clearAdminSession();
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/auth')) {
      window.location.assign('/auth/login');
    }
  },
});

export { API_BASE_URL };
