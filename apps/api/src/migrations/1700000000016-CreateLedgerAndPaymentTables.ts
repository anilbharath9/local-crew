import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ledger accounts/entries + payment_intents (Task 51 / Req 20.3, 20.4, 39.3).
 * `payouts` already exists from Task 37 — not recreated here.
 */
export class CreateLedgerAndPaymentTables1700000000016 implements MigrationInterface {
  name = 'CreateLedgerAndPaymentTables1700000000016';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ledger_accounts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        owner_type VARCHAR(20) NOT NULL,
        owner_id UUID NOT NULL,
        account_type VARCHAR(30) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT uq_ledger_accounts_owner_type UNIQUE (owner_type, owner_id, account_type),
        CONSTRAINT chk_ledger_accounts_owner_type
          CHECK (owner_type IN ('customer', 'partner', 'platform')),
        CONSTRAINT chk_ledger_accounts_account_type
          CHECK (account_type IN ('wallet', 'earnings', 'platform_fee', 'tax', 'refund', 'escrow'))
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ledger_accounts_owner
        ON ledger_accounts (owner_type, owner_id)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ledger_entries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        debit_account_id UUID NOT NULL REFERENCES ledger_accounts(id),
        credit_account_id UUID NOT NULL REFERENCES ledger_accounts(id),
        amount_paise BIGINT NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        entry_type VARCHAR(30) NOT NULL,
        booking_id UUID REFERENCES bookings(id),
        correlation_id UUID NOT NULL,
        description TEXT,
        immutable BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT chk_ledger_entries_amount_paise_positive CHECK (amount_paise > 0),
        CONSTRAINT chk_ledger_entries_distinct_accounts
          CHECK (debit_account_id <> credit_account_id)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ledger_entries_debit_account
        ON ledger_entries (debit_account_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ledger_entries_credit_account
        ON ledger_entries (credit_account_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ledger_entries_booking_id
        ON ledger_entries (booking_id)
      WHERE booking_id IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS payment_intents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id UUID NOT NULL REFERENCES bookings(id),
        customer_id UUID NOT NULL REFERENCES users(id),
        amount_paise BIGINT NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        gateway VARCHAR(30) NOT NULL,
        gateway_order_id VARCHAR(255),
        status VARCHAR(20) NOT NULL DEFAULT 'created',
        escrow_held BOOLEAN NOT NULL DEFAULT false,
        idempotency_key VARCHAR(255),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT uq_payment_intents_idempotency_key UNIQUE (idempotency_key),
        CONSTRAINT chk_payment_intents_amount_paise_positive CHECK (amount_paise > 0)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_payment_intents_booking_id
        ON payment_intents (booking_id)
    `);

    // Strengthen existing payouts table with positive-amount guard when missing.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'chk_payouts_amount_paise_positive'
        ) THEN
          ALTER TABLE payouts
            ADD CONSTRAINT chk_payouts_amount_paise_positive CHECK (amount_paise > 0);
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE payouts DROP CONSTRAINT IF EXISTS chk_payouts_amount_paise_positive
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_payment_intents_booking_id`);
    await queryRunner.query(`DROP TABLE IF EXISTS payment_intents`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ledger_entries_booking_id`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ledger_entries_credit_account`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ledger_entries_debit_account`);
    await queryRunner.query(`DROP TABLE IF EXISTS ledger_entries`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ledger_accounts_owner`);
    await queryRunner.query(`DROP TABLE IF EXISTS ledger_accounts`);
  }
}
