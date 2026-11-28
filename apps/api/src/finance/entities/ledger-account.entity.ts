import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToMany,
  Unique,
  Index,
} from 'typeorm';
import { LedgerEntry } from './ledger-entry.entity';

export type LedgerOwnerType = 'customer' | 'partner' | 'platform';

export type LedgerAccountType =
  | 'wallet'
  | 'earnings'
  | 'platform_fee'
  | 'tax'
  | 'refund'
  | 'escrow'
  /** Clearing account for self-reported cash/offline collections (Task 55 / Req 40.5). */
  | 'declared_cash';

@Entity('ledger_accounts')
@Unique('uq_ledger_accounts_owner_type', ['ownerType', 'ownerId', 'accountType'])
export class LedgerAccount {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_ledger_accounts_owner')
  @Column({ name: 'owner_type', type: 'varchar', length: 20 })
  ownerType!: LedgerOwnerType;

  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Column({ name: 'account_type', type: 'varchar', length: 30 })
  accountType!: LedgerAccountType;

  @Column({ type: 'varchar', length: 3, default: 'INR' })
  currency!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @OneToMany(() => LedgerEntry, (entry) => entry.debitAccount)
  debitEntries?: LedgerEntry[];

  @OneToMany(() => LedgerEntry, (entry) => entry.creditAccount)
  creditEntries?: LedgerEntry[];
}
