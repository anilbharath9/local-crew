import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { ServiceCategory } from './service-category.entity';

@Entity('category_policy_versions')
@Unique(['categoryId', 'version'])
export class CategoryPolicyVersion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId!: string;

  @ManyToOne(() => ServiceCategory, (cat) => cat.policyVersions, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category!: ServiceCategory;

  @Column({ type: 'int' })
  version!: number;

  @Column({ name: 'question_schema', type: 'jsonb' })
  questionSchema!: Record<string, any>;

  @Column({ name: 'pricing_models', type: 'text', array: true })
  pricingModels!: string[];

  @Column({ name: 'matching_rules', type: 'jsonb', default: {} })
  matchingRules!: Record<string, any>;

  @Column({ name: 'eligibility_requirements', type: 'jsonb', default: {} })
  eligibilityRequirements!: Record<string, any>;

  @Column({ name: 'verification_requirements', type: 'jsonb', default: {} })
  verificationRequirements!: Record<string, any>;

  @Column({ name: 'cancellation_policy', type: 'jsonb', default: {} })
  cancellationPolicy!: Record<string, any>;

  @Column({ name: 'sla_config', type: 'jsonb', default: {} })
  slaConfig!: Record<string, any>;

  @Column({ name: 'effective_from', type: 'timestamptz' })
  effectiveFrom!: Date;

  @Column({ name: 'effective_to', type: 'timestamptz', nullable: true })
  effectiveTo?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
