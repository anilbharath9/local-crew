import { InvalidAmountPaiseError } from './errors/invalid-amount-paise.error';

/**
 * Req 39.3 — monetary amounts are positive integer paise only.
 * Rejects floats, NaN, negatives, zero, and non-finite values.
 */
export function assertPositiveIntegerPaise(amountPaise: unknown): number {
  if (typeof amountPaise !== 'number' || !Number.isFinite(amountPaise)) {
    throw new InvalidAmountPaiseError(
      'amountPaise must be a finite number in smallest currency units (paise)',
    );
  }
  if (!Number.isInteger(amountPaise)) {
    throw new InvalidAmountPaiseError(
      'amountPaise must be an integer; floating-point money is prohibited',
    );
  }
  if (amountPaise <= 0) {
    throw new InvalidAmountPaiseError('amountPaise must be greater than zero');
  }
  return amountPaise;
}

/**
 * Wallet-style balance: credits increase, debits decrease (Req 41.4 / Property 4).
 */
export function computeAccountBalancePaise(
  creditSumPaise: number,
  debitSumPaise: number,
): number {
  return creditSumPaise - debitSumPaise;
}
