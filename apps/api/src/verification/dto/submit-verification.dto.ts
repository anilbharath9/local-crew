import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';

export class SubmitVerificationDto {
  @ApiProperty({ description: 'Verification case to attach documents to' })
  @IsUUID()
  caseId!: string;

  @ApiProperty({
    enum: ['aadhaar', 'pan', 'gstin', 'driving_license', 'facility_registration', 'portfolio'],
  })
  @IsString()
  @IsIn(['aadhaar', 'pan', 'gstin', 'driving_license', 'facility_registration', 'portfolio'])
  evidenceType!: string;

  @ApiPropertyOptional({
    enum: ['digilocker', 'ocr'],
    description: 'Aadhaar source: DigiLocker (default) or OCR fallback upload',
  })
  @IsOptional()
  @IsIn(['digilocker', 'ocr'])
  source?: 'digilocker' | 'ocr';

  @ApiPropertyOptional({
    description: 'Required for OCR / non-DigiLocker submissions',
  })
  @IsOptional()
  @IsString()
  documentUrl?: string;

  @ApiPropertyOptional({
    description: 'OCR-extracted name (Phase 1 OCR fallback stub)',
  })
  @IsOptional()
  @IsString()
  ocrName?: string;
}
