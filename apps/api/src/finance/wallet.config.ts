import { PLATFORM_LEDGER_OWNER_ID } from './escrow.config';

export { PLATFORM_LEDGER_OWNER_ID };

/** Default ₹50 referral bonus for each side (Req 41.2). */
export const DEFAULT_REFERRAL_REWARD_PAISE = 5_000;

export function getReferralRewardPaise(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const n = Number(env.REFERRAL_REWARD_PAISE ?? DEFAULT_REFERRAL_REWARD_PAISE);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_REFERRAL_REWARD_PAISE;
}

/** Req 41.5 — external wallet withdrawals off unless admin enables. */
export function isWalletExternalWithdrawEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const raw = (
    env.ADMIN_WALLET_WITHDRAWALS_ENABLED ??
    env.WALLET_EXTERNAL_WITHDRAW_ENABLED ??
    'false'
  )
    .toString()
    .trim()
    .toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}

export function generateReferralCode(userId: string): string {
  const compact = userId.replace(/-/g, '').slice(0, 8).toUpperCase();
  return `SNX${compact}`;
}
