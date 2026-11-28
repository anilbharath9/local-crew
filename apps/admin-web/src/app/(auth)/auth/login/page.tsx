'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiClientError } from '@localcrew/api-client';
import { apiClient } from '@/lib/api';
import { writeAdminSession } from '@/lib/session';

type Step = 'phone' | 'otp';

export default function AdminLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function requestOtp(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await apiClient.auth.requestOtp(phone.trim());
      setStep('otp');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to send OTP');
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const result = await apiClient.auth.verifyOtp({
        phone: phone.trim(),
        otp: otp.trim(),
        deviceFingerprint: 'admin-web',
        platform: 'web',
      });

      writeAdminSession({
        accessToken: result.tokens.accessToken,
        refreshToken: result.tokens.refreshToken,
        role: result.user.role,
        mfaVerified: result.tokens.mfaVerified === true,
      });

      router.replace(result.tokens.mfaVerified ? '/dashboard' : '/auth/mfa');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'OTP verification failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shell">
      <div className="panel stack" style={{ maxWidth: 420, margin: '4rem auto' }}>
        <div>
          <h1>Admin sign in</h1>
          <p className="muted">Local Crew CRM — phone OTP, then MFA.</p>
        </div>

        {step === 'phone' ? (
          <form className="stack" onSubmit={requestOtp}>
            <label>
              Phone (E.164)
              <input
                type="tel"
                autoComplete="tel"
                placeholder="+9198XXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </label>
            {error ? <p className="error">{error}</p> : null}
            <button type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Send OTP'}
            </button>
          </form>
        ) : (
          <form className="stack" onSubmit={verifyOtp}>
            <label>
              OTP code
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                required
              />
            </label>
            {error ? <p className="error">{error}</p> : null}
            <div className="row">
              <button type="submit" disabled={busy}>
                {busy ? 'Verifying…' : 'Continue'}
              </button>
              <button
                type="button"
                className="ghost"
                disabled={busy}
                onClick={() => {
                  setStep('phone');
                  setOtp('');
                  setError(null);
                }}
              >
                Change phone
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
