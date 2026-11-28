import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ServiceListing } from './service-listing.entity';

@Entity('service_areas')
export class ServiceArea {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'listing_id', type: 'uuid' })
  listingId!: string;

  @ManyToOne(() => ServiceListing, (listing) => listing.serviceAreas, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listing_id' })
  listing!: ServiceListing;

  @Column({ name: 'coverage_type', type: 'varchar', length: 20 })
  coverageType!: 'polygon' | 'pincode' | 'radius';

  @Index('idx_service_areas_geom', { spatial: true })
  @Column({
    type: 'geography',
    spatialFeatureType: 'Geometry',
    srid: 4326,
    nullable: true,
  })
  geom?: Record<string, any> | string | null;

  @Column({ type: 'text', array: true, nullable: true })
  pincodes?: string[] | null;

  @Column({ name: 'radius_km', type: 'int', nullable: true })
  radiusKm?: number | null;

  @Column({
    name: 'origin_point',
    type: 'geography',
    spatialFeatureType: 'Point',
    srid: 4326,
    nullable: true,
  })
  originPoint?: Record<string, any> | string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
