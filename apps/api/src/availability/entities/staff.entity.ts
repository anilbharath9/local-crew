import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { Partner } from '../../partner/entities/partner.entity';
import { Organization } from '../../partner/entities/organization.entity';
import { StaffSkill } from './staff-skill.entity';

export type StaffStatus = 'active' | 'inactive' | 'suspended';

@Entity('staff')
export class Staff {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_staff_partner_id')
  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @ManyToOne(() => Partner, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'partner_id' })
  partner!: Partner;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId?: string | null;

  @ManyToOne(() => Organization, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization | null;

  @Column({ name: 'full_name', type: 'varchar', length: 255 })
  fullName!: string;

  @Column({ name: 'phone_e164', type: 'varchar', length: 15, nullable: true })
  phoneE164?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: StaffStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @OneToMany(() => StaffSkill, (skill) => skill.staff)
  skills?: StaffSkill[];
}
