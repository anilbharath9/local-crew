import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class SendChatMessageDto {
  @ApiPropertyOptional({ maxLength: 4000 })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  bodyText?: string;

  @ApiPropertyOptional({ description: 'Public URL for an uploaded chat image' })
  @IsOptional()
  @IsUrl({ require_protocol: true })
  imageUrl?: string;

  @ApiPropertyOptional({ description: 'Object storage key from presigned upload' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  imageStorageKey?: string;
}