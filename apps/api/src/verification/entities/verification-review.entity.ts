import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { VerificationCase } from './verification-case.entity';

export type VerificationReviewDecision = 'approve' | 'reject' | 'request_corrections';

@Entity('verification_reviews')
export class VerificationReview {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'verification_case_id', type: 'uuid' })
  verificationCaseId!: string;

  @ManyToOne(() => VerificationCase, (verificationCase) => verificationCase.reviews, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'verification_case_id' })
  verificationCase!: VerificationCase;

  @Column({ name: 'reviewer_id', type: 'uuid' })
  reviewerId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reviewer_id' })
  reviewer!: User;

  @Column({ type: 'varchar', length: 20 })
  decision!: VerificationReviewDecision;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'checklist_results', type: 'jsonb', nullable: true })
  checklistResults?: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'reviewed_at', type: 'timestamptz' })
  reviewedAt!: Date;
}
