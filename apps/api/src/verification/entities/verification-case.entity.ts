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
import { VerificationState } from '@localcrew/shared-types';
import { Partner } from '../../partner/entities/partner.entity';
import { PartnerServiceEnrollment } from '../../partner/entities/partner-service-enrollment.entity';
import { ServiceCategory } from '../../catalog/entities/service-category.entity';
import { User } from '../../auth/entities/user.entity';
import { VerificationDocument } from './verification-document.entity';
import { VerificationReview } from './verification-review.entity';
import { CredentialExpiry } from './credential-expiry.entity';

@Entity('verification_cases')
export class VerificationCase {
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

  @Column({ name: 'enrollment_id', type: 'uuid' })
  enrollmentId!: string;

  @ManyToOne(() => PartnerServiceEnrollment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'enrollment_id' })
  enrollment!: PartnerServiceEnrollment;

  @Column({ type: 'varchar', length: 30, default: 'not_started' })
  status!: VerificationState;

  @Column({ name: 'review_methodology', type: 'jsonb', nullable: true })
  reviewMethodology?: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  jurisdiction?: string | null;

  @Column({ name: 'assigned_reviewer_id', type: 'uuid', nullable: true })
  assignedReviewerId?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_reviewer_id' })
  assignedReviewer?: User | null;

  @Column({ name: 'secondary_reviewer_id', type: 'uuid', nullable: true })
  secondaryReviewerId?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'secondary_reviewer_id' })
  secondaryReviewer?: User | null;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt?: Date | null;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt?: Date | null;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => VerificationDocument, (document) => document.verificationCase)
  documents?: VerificationDocument[];

  @OneToMany(() => VerificationReview, (review) => review.verificationCase)
  reviews?: VerificationReview[];

  @OneToMany(() => CredentialExpiry, (expiry) => expiry.verificationCase)
  credentialExpiries?: CredentialExpiry[];

  @BeforeUpdate()
  updateTimestamp() {
    this.updatedAt = new Date();
  }
}
