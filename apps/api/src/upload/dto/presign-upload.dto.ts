import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { UPLOAD_PURPOSES, UploadPurpose } from '../upload.constants';

export class PresignUploadDto {
  @ApiProperty({
    enum: UPLOAD_PURPOSES,
    description:
      'KYC evidence → private bucket; portfolio/listing_photo → public bucket',
  })
  @IsIn([...UPLOAD_PURPOSES])
  purpose!: UploadPurpose;

  @ApiProperty({
    example: 'image/jpeg',
    description: 'Declared Content-Type; must match allowlist for purpose',
  })
  @IsString()
  @MaxLength(100)
  mimeType!: string;

  @ApiProperty({
    example: 245760,
    description: 'Declared file size in bytes (enforced against purpose limits)',
  })
  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  fileSizeBytes!: number;

  @ApiPropertyOptional({ example: 'aadhaar-front.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;
}
