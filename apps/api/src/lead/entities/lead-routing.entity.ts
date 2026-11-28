import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Lead } from './lead.entity';
import { Partner } from '../../partner/entities/partner.entity';

@Entity('lead_routing')
@Unique(['leadId', 'partnerId'])
export class LeadRouting {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'lead_id', type: 'uuid' })
  leadId!: string;

  @ManyToOne(() => Lead, (lead) => lead.routings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'lead_id' })
  lead!: Lead;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @ManyToOne(() => Partner, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'partner_id' })
  partner!: Partner;

  @Column({ name: 'routing_reason', type: 'text', nullable: true })
  routingReason?: string | null;

  @CreateDateColumn({ name: 'routed_at', type: 'timestamptz' })
  routedAt!: Date;
}
