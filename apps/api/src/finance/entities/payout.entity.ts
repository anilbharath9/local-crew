import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Partner } from '../../partner/entities/partner.entity';

export type PayoutStatus = 'pending' | 'verified' | 'processed' | 'failed';

/**
 * Minimal payouts entity for penny-drop verification (Task 37 / Req 20.5).
 * Full ledger/payment models arrive in Task 51.
 */
@Entity('payouts')
export class Payout {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @ManyToOne(() => Partner, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'partner_id' })
  partner!: Partner;

  @Column({ name: 'amount_paise', type: 'bigint' })
  amountPaise!: string;

  @Column({ type: 'varchar', length: 3, default: 'INR' })
  currency!: string;

  /** Penny-drop verified bank account flag (Req 20.5). */
  @Column({ name: 'bank_account_verified', type: 'boolean', default: false })
  bankAccountVerified!: boolean;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: PayoutStatus;

  @Column({ name: 'gateway_payout_id', type: 'varchar', length: 255, nullable: true })
  gatewayPayoutId?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
