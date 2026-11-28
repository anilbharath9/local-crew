import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateLeadDto } from './dto/create-lead.dto';
import { RespondToLeadDto } from './dto/respond-lead.dto';
import { LeadService } from './lead.service';

@ApiTags('Leads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('leads')
export class LeadController {
  constructor(@Inject(LeadService) private readonly leadService: LeadService) {}

  @Get()
  @ApiOperation({ summary: 'List leads for the authenticated customer' })
  @ApiResponse({ status: 200, description: 'Customer lead feed' })
  async listMyLeads(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.leadService.listCustomerLeads(req.user.userId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new lead (requires authentication)' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiResponse({ status: 201, description: 'Lead created (DRAFT or SUBMITTED)' })
  @ApiResponse({ status: 409, description: 'Duplicate request with different payload' })
  @ApiResponse({ status: 422, description: 'Invalid questionnaire answers' })
  async createLead(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: CreateLeadDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.leadService.createLead(req.user.userId, dto, idempotencyKey);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit a DRAFT lead (DRAFT -> SUBMITTED)' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiResponse({ status: 201, description: 'Lead submitted' })
  @ApiResponse({ status: 409, description: 'Illegal state transition' })
  async submitLead(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.leadService.submitLead(id, req.user.userId, idempotencyKey);
  }

  @Post(':id/respond')
  @UseGuards(RolesGuard)
  @Roles('partner')
  @ApiOperation({ summary: 'Partner responds to a routed lead (accept, decline, or quote)' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiResponse({ status: 201, description: 'Lead response recorded and state transitioned' })
  @ApiResponse({ status: 403, description: 'Forbidden (not partner or not routed)' })
  @ApiResponse({ status: 409, description: 'Illegal state transition' })
  async respondToLead(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') id: string,
    @Body() dto: RespondToLeadDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.leadService.respondToLead(id, req.user.userId, dto, idempotencyKey);
  }
}
