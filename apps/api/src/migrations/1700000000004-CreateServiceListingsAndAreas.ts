import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateServiceListingsAndAreas1700000000004 implements MigrationInterface {
  name = 'CreateServiceListingsAndAreas1700000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS service_listings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
        category_id UUID NOT NULL REFERENCES service_categories(id),
        subcategory VARCHAR(100),
        title VARCHAR(255) NOT NULL,
        description TEXT,
        pricing_model VARCHAR(30) NOT NULL,
        pricing_label VARCHAR(100),
        lead_sla_minutes INT,
        crew_capacity INT,
        travel_radius_km INT,
        offered_contact_methods TEXT[] DEFAULT ARRAY['call','callback'],
        is_published BOOLEAN DEFAULT false,
        catalog_version INT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS service_areas (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        listing_id UUID NOT NULL REFERENCES service_listings(id) ON DELETE CASCADE,
        coverage_type VARCHAR(20) NOT NULL,
        geom GEOGRAPHY(Geometry, 4326),
        pincodes TEXT[],
        radius_km INT,
        origin_point GEOGRAPHY(Point, 4326),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_service_areas_geom
      ON service_areas USING GIST (geom);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_service_areas_origin_point
      ON service_areas USING GIST (origin_point);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_service_listings_published_category
      ON service_listings(category_id, is_published)
      WHERE is_published = true;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS service_areas CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS service_listings CASCADE;`);
  }
}
