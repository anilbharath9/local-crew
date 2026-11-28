import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBookingAndWorkSessionTables1700000000007 implements MigrationInterface {
  name = 'CreateBookingAndWorkSessionTables1700000000007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS bookings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id UUID NOT NULL REFERENCES users(id),
        partner_id UUID NOT NULL REFERENCES partners(id),
        category_id UUID NOT NULL REFERENCES service_categories(id),
        lead_id UUID REFERENCES leads(id),
        status VARCHAR(30) NOT NULL DEFAULT 'REQUESTED',
        agreed_rate_paise BIGINT NOT NULL,
        agreed_terms JSONB NOT NULL,
        customer_snapshot JSONB NOT NULL,
        partner_snapshot JSONB NOT NULL,
        catalog_version INT NOT NULL,
        scheduled_start TIMESTAMPTZ,
        scheduled_end TIMESTAMPTZ,
        actual_start TIMESTAMPTZ,
        actual_end TIMESTAMPTZ,
        completion_proof_urls TEXT[] DEFAULT '{}',
        idempotency_key VARCHAR(255),
        correlation_id UUID DEFAULT gen_random_uuid(),
        surge_multiplier DECIMAL(4,2) DEFAULT 1.0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE(idempotency_key)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_bookings_customer_status
      ON bookings(customer_id, status);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_bookings_partner_status
      ON bookings(partner_id, status);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS booking_assignments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
        staff_id UUID NOT NULL,
        vehicle_id UUID,
        assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE(booking_id, staff_id)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS booking_status_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
        from_state VARCHAR(30),
        to_state VARCHAR(30) NOT NULL,
        actor_id UUID,
        actor_type VARCHAR(10),
        reason TEXT,
        source VARCHAR(20) NOT NULL,
        idempotency_key VARCHAR(255),
        correlation_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_booking_status_events_booking
      ON booking_status_events(booking_id, created_at);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS work_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
        start_trigger VARCHAR(10) NOT NULL,
        started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        ended_at TIMESTAMPTZ,
        start_location GEOGRAPHY(Point, 4326),
        end_location GEOGRAPHY(Point, 4326),
        duration_seconds INT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS time_adjustments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        work_session_id UUID NOT NULL REFERENCES work_sessions(id) ON DELETE CASCADE,
        adjusted_by UUID NOT NULL,
        old_duration_seconds INT NOT NULL,
        new_duration_seconds INT NOT NULL,
        reason TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS recurring_booking_plans (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id UUID NOT NULL REFERENCES users(id),
        partner_id UUID NOT NULL REFERENCES partners(id),
        category_id UUID NOT NULL REFERENCES service_categories(id),
        cadence VARCHAR(10) NOT NULL,
        schedule JSONB NOT NULL,
        next_occurrence TIMESTAMPTZ,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        crew_continuity_required BOOLEAN DEFAULT false,
        mandate_id VARCHAR(255),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS recurring_booking_plans CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS time_adjustments CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS work_sessions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS booking_status_events CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS booking_assignments CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS bookings CASCADE;`);
  }
}
