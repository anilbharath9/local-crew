import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { Partner } from '../../partner/entities/partner.entity';
import { ServiceCategory } from '../../catalog/entities/service-category.entity';

@Entity('recurring_booking_plans')
export class RecurringBookingPlan {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer!: User;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @ManyToOne(() => Partner, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'partner_id' })
  partner!: Partner;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId!: string;

  @ManyToOne(() => ServiceCategory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category!: ServiceCategory;

  @Column({ type: 'varchar', length: 10 })
  cadence!: 'hourly' | 'weekly' | 'monthly';

  @Column({ type: 'jsonb' })
  schedule!: Record<string, unknown>;

  @Column({ name: 'next_occurrence', type: 'timestamptz', nullable: true })
  nextOccurrence?: Date | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: 'active' | 'paused' | 'cancelled';

  @Column({ name: 'crew_continuity_required', type: 'boolean', default: false })
  crewContinuityRequired!: boolean;

  @Column({ name: 'mandate_id', type: 'varchar', length: 255, nullable: true })
  mandateId?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
