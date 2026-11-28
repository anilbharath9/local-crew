import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CallbackService } from './callback.service';
import { ContactConfirmationService } from './contact-confirmation.service';
import {
  ContactCaseDecisionDto,
  CreateCallbackDto,
  PartnerCallbackActionDto,
} from './dto/callback.dto';

@ApiTags('Callbacks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class CallbackController {
  constructor(
    @Inject(CallbackService) private readonly callbackService: CallbackService,
    @Inject(ContactConfirmationService)
    private readonly contactConfirmationService: ContactConfirmationService,
  ) {}

  @Post('callbacks')
  @ApiOperation({ summary: 'Create a callback request (Req 9.1)' })
  async createCallback(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: CreateCallbackDto,
  ) {
    return this.callbackService.createCallback(req.user.userId, dto);
  }

  @Get('callbacks/:id')
  @ApiOperation({ summary: 'Get callback request for the authenticated customer' })
  async getCallback(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
  ) {
    return this.callbackService.getForCustomer(req.user.userId, id);
  }

  @Post('callbacks/:id/respond')
  @UseGuards(RolesGuard)
  @Roles('partner')
  @ApiOperation({ summary: 'Partner acknowledges / updates callback outcome' })
  async partnerRespond(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
    @Body() dto: PartnerCallbackActionDto,
  ) {
    return this.callbackService.partnerAction(req.user.userId, id, dto);
  }

  @Post('contact-cases/:leadId/confirm')
  @ApiOperation({
    summary:
      'Customer or partner confirms contact case → BOOKING (Req 36.16). Dial alone never confirms.',
  })
  async confirmCase(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('leadId') leadId: string,
    @Body() dto: ContactCaseDecisionDto,
  ) {
    return this.contactConfirmationService.confirmContactCase(req.user.userId, leadId, {
      note: dto.note,
    });
  }

  @Post('contact-cases/:leadId/decline')
  @ApiOperation({ summary: 'Customer or partner declines pending contact case' })
  async declineCase(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('leadId') leadId: string,
    @Body() dto: ContactCaseDecisionDto,
  ) {
    return this.contactConfirmationService.declineContactCase(req.user.userId, leadId, {
      note: dto.note,
    });
  }
}
