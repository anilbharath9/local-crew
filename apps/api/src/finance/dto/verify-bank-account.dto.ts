import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';

export class VerifyBankAccountDto {
  @ApiProperty({ example: '123456789012', description: 'Bank account number' })
  @IsString()
  @Length(6, 20)
  @Matches(/^\d+$/)
  accountNumber!: string;

  @ApiProperty({ example: 'HDFC0001234', description: 'IFSC code' })
  @IsString()
  @Length(11, 11)
  @Matches(/^[A-Z]{4}0[A-Z0-9]{6}$/i)
  ifsc!: string;
}
