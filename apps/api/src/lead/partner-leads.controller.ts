import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { LeadService } from './lead.service';

@ApiTags('Partner Leads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('partner')
@Controller('partner/leads')
export class PartnerLeadsController {
  constructor(private readonly leadService: LeadService) {}

  @Get()
  @ApiOperation({ summary: 'List leads routed to the authenticated partner' })
  @ApiResponse({ status: 200, description: 'Partner lead feed with SLA and masked phone' })
  async listLeads(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.leadService.listPartnerLeads(req.user.userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a routed lead detail for the authenticated partner' })
  @ApiResponse({ status: 200, description: 'Lead detail with masked customer phone' })
  @ApiResponse({ status: 403, description: 'Lead not routed to this partner' })
  async getLead(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
  ) {
    return this.leadService.getPartnerLead(req.user.userId, id);
  }
}
