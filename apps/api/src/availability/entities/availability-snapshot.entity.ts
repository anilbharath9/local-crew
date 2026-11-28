import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
} from 'typeorm';

export type AvailabilityOwnerType = 'partner' | 'staff';

/** Customer-facing truth labels (Req 12.4). */
export type AvailabilityStatus =
  | 'available'
  | 'busy'
  | 'reserved'
  | 'offline'
  | 'paused'
  | 'unknown';

/** How the snapshot was produced (Req 12.1–12.3). */
export type AvailabilitySource = 'check_in' | 'system_derived' | 'reported' | 'stale';

/**
 * Point-in-time availability for a partner or staff member (Req 12).
 * Stale check-in windows are enforced by AvailabilityService (Task 45), not DDL.
 */
@Entity('availability_snapshots')
@Index('idx_availability_snapshots_owner', ['ownerType', 'ownerId', 'lastUpdatedAt'])
export class AvailabilitySnapshot {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'owner_type', type: 'varchar', length: 10 })
  ownerType!: AvailabilityOwnerType;

  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Column({ type: 'varchar', length: 20 })
  status!: AvailabilityStatus;

  @Column({ type: 'varchar', length: 20 })
  source!: AvailabilitySource;

  @Column({
    name: 'last_updated_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  lastUpdatedAt!: Date;

  @Column({
    name: 'location_point',
    type: 'geography',
    spatialFeatureType: 'Point',
    srid: 4326,
    nullable: true,
  })
  locationPoint?: Record<string, unknown> | string | null;
}
