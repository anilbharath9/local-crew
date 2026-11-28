/** Normalize Indian 10-digit or E.164 input to E.164 (`+91…`). */
export function normalizePhoneE164(input: string): string | null {
  const trimmed = input.trim().replace(/[\s-]/g, '');
  if (/^\+[1-9]\d{1,14}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^0\d{10}$/.test(trimmed)) {
    return `+91${trimmed.slice(1)}`;
  }
  if (/^[6-9]\d{9}$/.test(trimmed)) {
    return `+91${trimmed}`;
  }
  return null;
}

export function isValidOtp(otp: string): boolean {
  return /^\d{6}$/.test(otp.trim());
}
