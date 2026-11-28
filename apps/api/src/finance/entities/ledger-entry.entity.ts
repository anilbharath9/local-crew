import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  BeforeUpdate,
  BeforeRemove,
  Index,
} from 'typeorm';
import { LedgerAccount } from './ledger-account.entity';
import { LedgerEntryImmutableError } from '../errors/ledger-entry-immutable.error';

export type LedgerEntryType =
  | 'job_payment'
  | 'platform_fee'
  | 'tax'
  | 'refund'
  | 'wallet_credit'
  | 'wallet_debit'
  | 'payout'
  | 'commission';

/**
 * Immutable double-entry ledger row (Req 20.3, 20.4, 39.3).
 * Corrections must be offsetting inserts — never UPDATE/DELETE.
 */
@Entity('ledger_entries')
export class LedgerEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_ledger_entries_debit_account')
  @Column({ name: 'debit_account_id', type: 'uuid' })
  debitAccountId!: string;

  @ManyToOne(() => LedgerAccount, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'debit_account_id' })
  debitAccount!: LedgerAccount;

  @Index('idx_ledger_entries_credit_account')
  @Column({ name: 'credit_account_id', type: 'uuid' })
  creditAccountId!: string;

  @ManyToOne(() => LedgerAccount, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'credit_account_id' })
  creditAccount!: LedgerAccount;

  /** Smallest currency unit — positive integer paise only (Req 39.3). */
  @Column({ name: 'amount_paise', type: 'bigint' })
  amountPaise!: string;

  @Column({ type: 'varchar', length: 3, default: 'INR' })
  currency!: string;

  @Column({ name: 'entry_type', type: 'varchar', length: 30 })
  entryType!: LedgerEntryType;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId?: string | null;

  @Column({ name: 'correlation_id', type: 'uuid' })
  correlationId!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'boolean', default: true })
  immutable!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @BeforeUpdate()
  protectFromUpdate(): void {
    throw new LedgerEntryImmutableError('UPDATE');
  }

  @BeforeRemove()
  protectFromRemove(): void {
    throw new LedgerEntryImmutableError('DELETE');
  }
}
