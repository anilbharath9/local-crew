/**
 * Regulated escrow settings (Req 40.4).
 * Feature flag + fee/tax bps + dispute window — env-overridable for tests.
 */
export const PLATFORM_LEDGER_OWNER_ID =
  process.env.PLATFORM_LEDGER_OWNER_ID ?? '00000000-0000-4000-8000-000000000001';

/** Default 10% platform fee (1000 basis points). */
export const DEFAULT_PLATFORM_FEE_BPS = 1000;

/** Default 18% tax on platform fee (1800 basis points). */
export const DEFAULT_TAX_ON_FEE_BPS = 1800;

/** Default 72h dispute window after SERVICE_MARKED_COMPLETE. */
export const DEFAULT_ESCROW_DISPUTE_WINDOW_MS = 72 * 60 * 60 * 1000;

export function isInAppPaymentsEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const raw = (env.IN_APP_PAYMENTS ?? env.FEATURE_IN_APP_PAYMENTS ?? 'false')
    .toString()
    .trim()
    .toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}

export function getPlatformFeeBps(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.PLATFORM_FEE_BPS ?? DEFAULT_PLATFORM_FEE_BPS);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_PLATFORM_FEE_BPS;
}

export function getTaxOnFeeBps(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.TAX_ON_FEE_BPS ?? DEFAULT_TAX_ON_FEE_BPS);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_TAX_ON_FEE_BPS;
}

export function getEscrowDisputeWindowMs(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const n = Number(env.ESCROW_DISPUTE_WINDOW_MS ?? DEFAULT_ESCROW_DISPUTE_WINDOW_MS);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_ESCROW_DISPUTE_WINDOW_MS;
}

/** Split gross paise into partner net, platform fee, and tax (all integers). */
export function splitEscrowSettlement(
  grossPaise: number,
  feeBps: number = DEFAULT_PLATFORM_FEE_BPS,
  taxOnFeeBps: number = DEFAULT_TAX_ON_FEE_BPS,
): { grossPaise: number; feePaise: number; taxPaise: number; netPaise: number } {
  const gross = Math.max(0, Math.floor(grossPaise));
  let feePaise = Math.floor((gross * feeBps) / 10_000);
  let taxPaise = Math.floor((feePaise * taxOnFeeBps) / 10_000);
  if (feePaise + taxPaise > gross) {
    taxPaise = Math.max(0, gross - feePaise);
  }
  if (feePaise > gross) {
    feePaise = gross;
    taxPaise = 0;
  }
  const netPaise = gross - feePaise - taxPaise;
  return { grossPaise: gross, feePaise, taxPaise, netPaise };
}
