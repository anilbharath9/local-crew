import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601, IsString, IsUUID, Length, Matches } from 'class-validator';

export class VerifyDrivingLicenseDto {
  @ApiProperty({ description: 'Verification case to attach the driving license document to' })
  @IsUUID()
  caseId!: string;

  @ApiProperty({ example: 'TS1234567890123' })
  @IsString()
  @Length(5, 20)
  licenseNumber!: string;

  @ApiProperty({ example: '1990-01-15', description: 'Date of birth YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dob!: string;

  @ApiProperty({ example: 'Demo Partner' })
  @IsString()
  @Length(1, 255)
  name!: string;

  @ApiProperty({ example: 'TS', description: 'Issuing state code' })
  @IsString()
  @Length(2, 3)
  stateCode!: string;
}
