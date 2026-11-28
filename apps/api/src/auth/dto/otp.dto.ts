import { IsString, Matches, IsIn, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RequestOtpDto {
  @ApiProperty({
    example: '+919999900001',
    description: 'E.164 formatted phone number with country code',
  })
  @IsString()
  @Matches(/^\+[1-9]\d{1,14}$/, {
    message: 'phone must be a valid E.164 phone number, e.g. +919999900001',
  })
  phone!: string;
}

export class VerifyOtpDto {
  @ApiProperty({
    example: '+919999900001',
    description: 'E.164 formatted phone number',
  })
  @IsString()
  @Matches(/^\+[1-9]\d{1,14}$/)
  phone!: string;

  @ApiProperty({ example: '123456', description: '6-digit OTP code' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'otp must be a 6-digit numeric string' })
  otp!: string;

  @ApiProperty({ example: 'device_fp_abc123', description: 'Unique device fingerprint' })
  @IsString()
  deviceFingerprint!: string;

  @ApiProperty({ example: 'android', enum: ['android', 'ios', 'web'] })
  @IsIn(['android', 'ios', 'web'])
  platform!: 'android' | 'ios' | 'web';

  @ApiPropertyOptional({ example: 'fcm_push_token_xyz' })
  @IsOptional()
  @IsString()
  pushToken?: string;
}
