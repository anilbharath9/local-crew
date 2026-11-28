/**
 * Domain error: monetary amounts must be positive integer paise (Req 39.3).
 */
export class InvalidAmountPaiseError extends Error {
  readonly code = 'INVALID_AMOUNT_PAISE';

  constructor(message: string) {
    super(message);
    this.name = 'InvalidAmountPaiseError';
  }
}
