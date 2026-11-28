import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { VerificationCase } from './verification-case.entity';

export type VerificationEvidenceType =
  | 'aadhaar'
  | 'pan'
  | 'gstin'
  | 'driving_license'
  | 'facility_registration'
  | 'portfolio';

export type AuthenticityStatus = 'verified' | 'pending' | 'failed';

@Entity('verification_documents')
export class VerificationDocument {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'verification_case_id', type: 'uuid' })
  verificationCaseId!: string;

  @ManyToOne(() => VerificationCase, (verificationCase) => verificationCase.documents, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'verification_case_id' })
  verificationCase!: VerificationCase;

  @Column({ name: 'evidence_type', type: 'varchar', length: 50 })
  evidenceType!: VerificationEvidenceType | string;

  @Column({ name: 'document_url', type: 'text' })
  documentUrl!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  issuer?: string | null;

  @Column({ name: 'issue_date', type: 'date', nullable: true })
  issueDate?: string | null;

  @Column({ name: 'expiry_date', type: 'date', nullable: true })
  expiryDate?: string | null;

  @Column({ name: 'authenticity_status', type: 'varchar', length: 20, nullable: true })
  authenticityStatus?: AuthenticityStatus | null;

  @Column({ name: 'ocr_data', type: 'jsonb', nullable: true })
  ocrData?: Record<string, unknown> | null;

  @Column({ name: 'digilocker_reference', type: 'varchar', length: 255, nullable: true })
  digilockerReference?: string | null;

  @CreateDateColumn({ name: 'uploaded_at', type: 'timestamptz' })
  uploadedAt!: Date;
}
