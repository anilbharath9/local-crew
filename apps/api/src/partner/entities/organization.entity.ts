import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToMany,
} from 'typeorm';
import { Partner } from './partner.entity';
import { OrganizationMembership } from './organization-membership.entity';
import { OrganizationBranch } from './organization-branch.entity';

@Entity('organizations')
export class Organization {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'legal_name', type: 'varchar', length: 255 })
  legalName!: string;

  @Column({ name: 'org_type', type: 'varchar', length: 50 })
  orgType!: 'team' | 'hospital' | 'fleet_operator' | 'agency';

  @Column({ type: 'varchar', length: 15, nullable: true })
  gstin?: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  pan?: string | null;

  @Column({ name: 'registration_number', type: 'varchar', length: 100, nullable: true })
  registrationNumber?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @OneToMany(() => Partner, (partner) => partner.organization)
  partners?: Partner[];

  @OneToMany(() => OrganizationMembership, (membership) => membership.organization)
  memberships?: OrganizationMembership[];

  @OneToMany(() => OrganizationBranch, (branch) => branch.organization)
  branches?: OrganizationBranch[];
}
