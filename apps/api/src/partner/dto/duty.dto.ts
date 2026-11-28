import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsUUID } from 'class-validator';

export class UpdateDutyDto {
  @ApiProperty({
    description: 'true = On Duty (start/continue session); false = Off Duty (end open session)',
    example: true,
  })
  @IsBoolean()
  onDuty!: boolean;

  @ApiPropertyOptional({
    description: 'Optional device UUID bound to this duty session',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsOptional()
  @IsUUID()
  deviceId?: string;
}
