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
  Index,
} from 'typeorm';
import { LeadState } from '@localcrew/shared-types';
import { User } from '../../auth/entities/user.entity';
import { ServiceCategory } from '../../catalog/entities/service-category.entity';
import { ServiceListing } from '../../catalog/entities/service-listing.entity';
import { LeadRouting } from './lead-routing.entity';
import { LeadResponse } from './lead-response.entity';
import { Quote } from './quote.entity';

@Entity('leads')
export class Lead {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer!: User;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId!: string;

  @ManyToOne(() => ServiceCategory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category!: ServiceCategory;

  @Column({ name: 'listing_id', type: 'uuid', nullable: true })
  listingId?: string | null;

  @ManyToOne(() => ServiceListing, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'listing_id' })
  listing?: ServiceListing | null;

  @Column({ type: 'varchar', length: 30, default: 'DRAFT' })
  status!: LeadState;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  answers!: Record<string, unknown>;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  attachments!: unknown[];

  @Column({ name: 'catalog_version', type: 'int' })
  catalogVersion!: number;

  @Index('uq_leads_idempotency_key', { unique: true })
  @Column({ name: 'idempotency_key', type: 'varchar', length: 255, nullable: true, unique: true })
  idempotencyKey?: string | null;

  @Column({ name: 'correlation_id', type: 'uuid', default: () => 'gen_random_uuid()' })
  correlationId!: string;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt?: Date | null;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => LeadRouting, (routing) => routing.lead)
  routings?: LeadRouting[];

  @OneToMany(() => LeadResponse, (response) => response.lead)
  responses?: LeadResponse[];

  @OneToMany(() => Quote, (quote) => quote.lead)
  quotes?: Quote[];

  @BeforeUpdate()
  updateTimestamp() {
    this.updatedAt = new Date();
  }
}
