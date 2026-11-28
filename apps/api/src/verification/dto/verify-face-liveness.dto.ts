import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class VerifyFaceLivenessDto {
  @ApiProperty({ description: 'Verification case to attach the face liveness result to' })
  @IsUUID()
  caseId!: string;

  @ApiProperty({
    description: 'Base64-encoded selfie frame captured after on-device liveness',
  })
  @IsString()
  @MinLength(8)
  selfieBase64!: string;

  @ApiProperty({
    description: 'Reference government-ID verification_documents.id for template matching',
  })
  @IsUUID()
  referenceDocumentId!: string;

  @ApiPropertyOptional({
    description: 'On-device ML Kit liveness confirmation (defaults to true when omitted)',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  livenessConfirmed?: boolean;
}
