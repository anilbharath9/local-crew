import { IsString, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Refresh token issued during OTP verify or previous refresh',
    example: '550e8400-e29b-41d4-a716-446655440000.a1b2c3d4...',
  })
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}

export class RevokeSessionDto {
  @ApiPropertyOptional({
    description: 'Optional specific session ID to revoke; defaults to the current session',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsOptional()
  @IsUUID()
  sessionId?: string;
}
