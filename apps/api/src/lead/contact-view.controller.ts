import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ContactViewService } from './contact-view.service';

class RecordContactViewDto {
  @IsOptional()
  @IsUUID()
  listingId?: string;
}

@ApiTags('Providers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('providers')
export class ContactViewController {
  constructor(private readonly contactViewService: ContactViewService) {}

  @Post(':id/contact-view')
  @ApiOperation({
    summary:
      'Record business contact reveal (Direct Call). Does not confirm booking (Req 36.14–36.15).',
  })
  async recordContactView(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') partnerId: string,
    @Body() body: RecordContactViewDto,
  ) {
    return this.contactViewService.recordContactView(req.user.userId, partnerId, {
      listingId: body?.listingId,
    });
  }
}
