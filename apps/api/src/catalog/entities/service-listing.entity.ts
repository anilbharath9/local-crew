import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  BeforeUpdate,
} from 'typeorm';
import { Partner } from '../../partner/entities/partner.entity';
import { ServiceCategory } from './service-category.entity';
import { ServiceArea } from './service-area.entity';

@Entity('service_listings')
export class ServiceListing {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @ManyToOne(() => Partner, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'partner_id' })
  partner!: Partner;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId!: string;

  @ManyToOne(() => ServiceCategory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category!: ServiceCategory;

  @Column({ type: 'varchar', length: 100, nullable: true })
  subcategory?: string | null;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'pricing_model', type: 'varchar', length: 30 })
  pricingModel!: string;

  @Column({ name: 'pricing_label', type: 'varchar', length: 100, nullable: true })
  pricingLabel?: string | null;

  @Column({ name: 'lead_sla_minutes', type: 'int', nullable: true })
  leadSlaMinutes?: number | null;

  @Column({ name: 'crew_capacity', type: 'int', nullable: true })
  crewCapacity?: number | null;

  @Column({ name: 'travel_radius_km', type: 'int', nullable: true })
  travelRadiusKm?: number | null;

  @Column({
    name: 'offered_contact_methods',
    type: 'text',
    array: true,
    default: () => "ARRAY['call','callback']",
  })
  offeredContactMethods!: string[];

  @Column({ name: 'is_published', type: 'boolean', default: false })
  isPublished!: boolean;

  @Column({ name: 'catalog_version', type: 'int', nullable: true })
  catalogVersion?: number | null;

  /**
   * Category-specific partner profile fields (e.g. ElectricalExtraProfile).
   * Never store government ID numbers or real medical PII here.
   */
  @Column({ name: 'extra_profile', type: 'jsonb', default: () => "'{}'::jsonb" })
  extraProfile!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => ServiceArea, (area) => area.listing)
  serviceAreas?: ServiceArea[];

  @BeforeUpdate()
  updateTimestamp() {
    this.updatedAt = new Date();
  }
}
