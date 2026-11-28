import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Lead } from './lead.entity';
import { Partner } from '../../partner/entities/partner.entity';

export type LeadResponseType = 'accept' | 'decline' | 'quote' | 'clarify' | 'alternate_slot';

@Entity('lead_responses')
export class LeadResponse {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'lead_id', type: 'uuid' })
  leadId!: string;

  @ManyToOne(() => Lead, (lead) => lead.responses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'lead_id' })
  lead!: Lead;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @ManyToOne(() => Partner, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'partner_id' })
  partner!: Partner;

  @Column({ name: 'response_type', type: 'varchar', length: 20 })
  responseType!: LeadResponseType;

  @Column({ type: 'text', nullable: true })
  reason?: string | null;

  @CreateDateColumn({ name: 'responded_at', type: 'timestamptz' })
  respondedAt!: Date;
}
