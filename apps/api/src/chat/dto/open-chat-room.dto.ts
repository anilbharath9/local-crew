import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';

export class OpenChatRoomDto {
  @ApiPropertyOptional({ description: 'Open in-app support chat with an agent' })
  @IsBoolean()
  @IsOptional()
  support?: boolean;

  @ApiPropertyOptional({ enum: ['lead', 'booking', 'support'] })
  @IsIn(['lead', 'booking', 'support'])
  @IsOptional()
  roomType?: 'lead' | 'booking' | 'support';

  @ApiPropertyOptional({ description: 'Optional subject for a new support case' })
  @IsString()
  @MaxLength(500)
  @IsOptional()
  subject?: string;

  @ApiPropertyOptional({ description: 'Lead scope for customer-partner chat' })
  @ValidateIf((o: OpenChatRoomDto) => !o.bookingId && !o.support && o.roomType !== 'support')
  @IsUUID()
  @IsOptional()
  leadId?: string;

  @ApiPropertyOptional({ description: 'Booking scope for customer-partner chat' })
  @ValidateIf((o: OpenChatRoomDto) => !o.leadId && !o.support && o.roomType !== 'support')
  @IsUUID()
  @IsOptional()
  bookingId?: string;

  @ApiPropertyOptional({
    description: 'Partner on a lead-scoped room (required when multiple partners are routed)',
  })
  @IsUUID()
  @IsOptional()
  partnerId?: string;
}