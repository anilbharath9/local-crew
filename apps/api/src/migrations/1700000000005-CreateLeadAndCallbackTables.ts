import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateLeadAndCallbackTables1700000000005 implements MigrationInterface {
  name = 'CreateLeadAndCallbackTables1700000000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS leads (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id UUID NOT NULL REFERENCES users(id),
        category_id UUID NOT NULL REFERENCES service_categories(id),
        listing_id UUID REFERENCES service_listings(id),
        status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
        answers JSONB NOT NULL DEFAULT '{}',
        attachments JSONB DEFAULT '[]',
        catalog_version INT NOT NULL,
        idempotency_key VARCHAR(255),
        correlation_id UUID DEFAULT gen_random_uuid(),
        submitted_at TIMESTAMPTZ,
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE(idempotency_key)
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_leads_idempotency_key
      ON leads(idempotency_key)
      WHERE idempotency_key IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_leads_customer_status
      ON leads(customer_id, status);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS lead_routing (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
        partner_id UUID NOT NULL REFERENCES partners(id),
        routing_reason TEXT,
        routed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE(lead_id, partner_id)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_lead_routing_partner
      ON lead_routing(partner_id);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS lead_responses (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
        partner_id UUID NOT NULL REFERENCES partners(id),
        response_type VARCHAR(20) NOT NULL,
        reason TEXT,
        responded_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS quotes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
        partner_id UUID NOT NULL REFERENCES partners(id),
        version INT NOT NULL DEFAULT 1,
        amount_paise BIGINT NOT NULL,
        currency VARCHAR(3) DEFAULT 'INR',
        breakdown JSONB DEFAULT '{}',
        quote_basis TEXT,
        expires_at TIMESTAMPTZ,
        customer_status VARCHAR(20),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS callback_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id UUID NOT NULL REFERENCES users(id),
        partner_id UUID NOT NULL REFERENCES partners(id),
        lead_id UUID REFERENCES leads(id),
        status VARCHAR(20) NOT NULL DEFAULT 'CALLBACK_REQUESTED',
        customer_reported_outcome VARCHAR(20),
        partner_reported_outcome VARCHAR(20),
        requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_callback_requests_customer
      ON callback_requests(customer_id);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_callback_requests_partner
      ON callback_requests(partner_id);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS contact_views (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id UUID NOT NULL REFERENCES users(id),
        partner_id UUID NOT NULL REFERENCES partners(id),
        contact_number VARCHAR(15) NOT NULL,
        viewed_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS contact_views CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS callback_requests CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS quotes CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS lead_responses CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS lead_routing CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS leads CASCADE;`);
  }
}
