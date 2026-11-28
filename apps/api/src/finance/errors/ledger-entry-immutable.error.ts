/**
 * Domain error: ledger_entries are append-only (Req 20.3, 20.4).
 * Corrections must be offsetting inserts, never UPDATE/DELETE.
 */
export class LedgerEntryImmutableError extends Error {
  readonly code = 'LEDGER_ENTRY_IMMUTABLE';

  constructor(operation: 'UPDATE' | 'DELETE') {
    super(
      `ledger_entries are immutable: ${operation} is prohibited; use an offsetting entry instead`,
    );
    this.name = 'LedgerEntryImmutableError';
  }
}
