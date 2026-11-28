import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStaffAndAvailabilityTables1700000000012 implements MigrationInterface {
  name = 'CreateStaffAndAvailabilityTables1700000000012';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS staff (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
        organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
        full_name VARCHAR(255) NOT NULL,
        phone_e164 VARCHAR(15),
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_staff_partner_id ON staff(partner_id);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS staff_skills (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
        category_id UUID NOT NULL REFERENCES service_categories(id),
        skill_tags TEXT[] DEFAULT '{}',
        permitted_vehicle_types TEXT[] DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_staff_skills_staff_id ON staff_skills(staff_id);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS work_schedules (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        owner_type VARCHAR(10) NOT NULL,
        owner_id UUID NOT NULL,
        day_of_week SMALLINT,
        start_time TIME,
        end_time TIME,
        is_available BOOLEAN DEFAULT true,
        effective_from DATE NOT NULL,
        effective_to DATE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CHECK (owner_type IN ('partner', 'staff')),
        CHECK (day_of_week IS NULL OR (day_of_week >= 0 AND day_of_week <= 6))
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_work_schedules_owner
      ON work_schedules(owner_type, owner_id);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS availability_snapshots (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        owner_type VARCHAR(10) NOT NULL,
        owner_id UUID NOT NULL,
        status VARCHAR(20) NOT NULL,
        source VARCHAR(20) NOT NULL,
        last_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        location_point GEOGRAPHY(Point, 4326),
        CHECK (owner_type IN ('partner', 'staff')),
        CHECK (status IN ('available', 'busy', 'reserved', 'offline', 'paused', 'unknown')),
        CHECK (source IN ('check_in', 'system_derived', 'reported', 'stale'))
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_availability_snapshots_owner
      ON availability_snapshots(owner_type, owner_id, last_updated_at);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS availability_snapshots CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS work_schedules CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS staff_skills CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS staff CASCADE;`);
  }
}
