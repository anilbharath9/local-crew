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
import { User } from '../../auth/entities/user.entity';
import { Organization } from './organization.entity';
import { PartnerServiceEnrollment } from './partner-service-enrollment.entity';
import { OrganizationMembership } from './organization-membership.entity';

@Entity('partners')
export class Partner {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId?: string | null;

  @ManyToOne(() => Organization, (org) => org.partners, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization | null;

  @Column({ name: 'partner_type', type: 'varchar', length: 20 })
  partnerType!: 'individual' | 'organization';

  @Column({ name: 'display_name', type: 'varchar', length: 255 })
  displayName!: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: 'pending' | 'needs_changes' | 'approved' | 'rejected';

  @Column({
    name: 'onboarding_step',
    type: 'varchar',
    length: 50,
    default: 'phone_verification',
  })
  onboardingStep!: string;

  /**
   * Working onboarding payload for address, coverage, and evidence refs.
   * Evidence upload storage keys come from UploadModule (`POST /v1/uploads/presign`).
   */
  @Column({
    name: 'onboarding_data',
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  onboardingData!: Record<string, unknown>;

  @Column({ name: 'consent_accepted_at', type: 'timestamptz', nullable: true })
  consentAcceptedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => PartnerServiceEnrollment, (enrollment) => enrollment.partner)
  enrollments?: PartnerServiceEnrollment[];

  @OneToMany(() => OrganizationMembership, (membership) => membership.partner)
  memberships?: OrganizationMembership[];

  @BeforeUpdate()
  updateTimestamp() {
    this.updatedAt = new Date();
  }
}
