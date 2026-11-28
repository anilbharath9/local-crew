import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { VerificationCase } from './verification-case.entity';

@Entity('credential_expiries')
export class CredentialExpiry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'verification_case_id', type: 'uuid' })
  verificationCaseId!: string;

  @ManyToOne(() => VerificationCase, (verificationCase) => verificationCase.credentialExpiries, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'verification_case_id' })
  verificationCase!: VerificationCase;

  @Column({ name: 'credential_type', type: 'varchar', length: 50 })
  credentialType!: string;

  @Column({ name: 'expiry_date', type: 'date' })
  expiryDate!: string;

  @Column({ name: 'recheck_due_at', type: 'timestamptz' })
  recheckDueAt!: Date;

  @Column({ name: 'notification_sent', type: 'boolean', default: false })
  notificationSent!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
