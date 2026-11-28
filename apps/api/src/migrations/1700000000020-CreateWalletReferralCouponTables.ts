import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Wallet referral codes + coupons (Task 57 / Req 41).
 * Wallet balances live on ledger_accounts (account_type = wallet); this migration
 * adds referral attribution and coupon catalog/redemption tables.
 */
export class CreateWalletReferralCouponTables1700000000020
  implements MigrationInterface
{
  name = 'CreateWalletReferralCouponTables1700000000020';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS referral_code VARCHAR(20),
        ADD COLUMN IF NOT EXISTS referred_by_user_id UUID
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_users_referral_code
        ON users (referral_code)
        WHERE referral_code IS NOT NULL
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE users
          ADD CONSTRAINT fk_users_referred_by
          FOREIGN KEY (referred_by_user_id) REFERENCES users(id)
          ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS referral_rewards (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        referee_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        referrer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
        referrer_credit_paise BIGINT NOT NULL,
        referee_credit_paise BIGINT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT uq_referral_rewards_referee UNIQUE (referee_user_id),
        CONSTRAINT chk_referral_rewards_amounts_positive
          CHECK (referrer_credit_paise > 0 AND referee_credit_paise > 0)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS coupons (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(40) NOT NULL,
        description TEXT,
        discount_type VARCHAR(20) NOT NULL,
        discount_value BIGINT NOT NULL,
        min_checkout_paise BIGINT NOT NULL DEFAULT 0,
        max_discount_paise BIGINT,
        max_redemptions INT,
        redemption_count INT NOT NULL DEFAULT 0,
        per_customer_limit INT NOT NULL DEFAULT 1,
        active BOOLEAN NOT NULL DEFAULT true,
        starts_at TIMESTAMPTZ,
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT uq_coupons_code UNIQUE (code),
        CONSTRAINT chk_coupons_discount_type
          CHECK (discount_type IN ('percent', 'fixed_paise')),
        CONSTRAINT chk_coupons_discount_value_positive CHECK (discount_value > 0),
        CONSTRAINT chk_coupons_min_checkout_nonneg CHECK (min_checkout_paise >= 0)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS coupon_redemptions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coupon_id UUID NOT NULL REFERENCES coupons(id) ON DELETE RESTRICT,
        customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
        checkout_amount_paise BIGINT NOT NULL,
        discount_paise BIGINT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT chk_coupon_redemptions_amounts_positive
          CHECK (checkout_amount_paise > 0 AND discount_paise > 0)
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_customer
        ON coupon_redemptions (customer_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon
        ON coupon_redemptions (coupon_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS coupon_redemptions`);
    await queryRunner.query(`DROP TABLE IF EXISTS coupons`);
    await queryRunner.query(`DROP TABLE IF EXISTS referral_rewards`);
    await queryRunner.query(`
      ALTER TABLE users DROP CONSTRAINT IF EXISTS fk_users_referred_by
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS uq_users_referral_code`);
    await queryRunner.query(`
      ALTER TABLE users
        DROP COLUMN IF EXISTS referred_by_user_id,
        DROP COLUMN IF EXISTS referral_code
    `);
  }
}
