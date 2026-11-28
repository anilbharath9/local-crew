import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Minimal payouts table for Task 37 penny-drop verification (Req 20.5).
 * Expanded finance schema (ledger, payment_intents) arrives in Task 51.
 */
export class CreatePayoutsTable1700000000010 implements MigrationInterface {
  name = 'CreatePayoutsTable1700000000010';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS payouts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        partner_id UUID NOT NULL REFERENCES partners(id),
        amount_paise BIGINT NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        bank_account_verified BOOLEAN NOT NULL DEFAULT false,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        gateway_payout_id VARCHAR(255),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_payouts_partner_id ON payouts (partner_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_payouts_partner_id`);
    await queryRunner.query(`DROP TABLE IF EXISTS payouts`);
  }
}
