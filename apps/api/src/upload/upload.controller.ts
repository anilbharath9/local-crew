import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PresignUploadDto } from './dto/presign-upload.dto';
import { UploadService } from './upload.service';

@ApiTags('Uploads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('uploads')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post('presign')
  @ApiOperation({
    summary:
      'Validate MIME/size and return a time-limited S3 PUT URL (private KYC vs public media)',
  })
  @ApiResponse({ status: 201, description: 'Presigned upload URL issued' })
  @ApiResponse({ status: 400, description: 'MIME or size validation failed' })
  async presign(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: PresignUploadDto,
  ) {
    return this.uploadService.validateAndPresignUpload(req.user.userId, dto);
  }
}
