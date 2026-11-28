'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiClientError } from '@localcrew/api-client';
import { apiClient } from '@/lib/api';
import { setAdminMfaVerified } from '@/lib/session';

export default function AdminMfaPage() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const result = await apiClient.auth.verifyAdminMfa(code.trim());
      if (!result.mfaVerified) {
        throw new Error('MFA verification was not accepted');
      }
      setAdminMfaVerified(true);
      router.replace('/dashboard');
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'MFA failed';
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shell">
      <div className="panel stack" style={{ maxWidth: 420, margin: '4rem auto' }}>
        <div>
          <h1>Verify MFA</h1>
          <p className="muted">Admins must complete TOTP MFA before accessing CRM surfaces.</p>
        </div>
        <form className="stack" onSubmit={onSubmit}>
          <label>
            Authentication code
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <button type="submit" disabled={busy}>
            {busy ? 'Verifying…' : 'Verify & continue'}
          </button>
        </form>
      </div>
    </div>
  );
}
