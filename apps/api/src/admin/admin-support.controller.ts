import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminMfaGuard } from '../auth/guards/admin-mfa.guard';
import { Roles, AdminSubRoles } from '../auth/decorators/roles.decorator';
import { ChatService } from '../chat/chat.service';
import { GetChatMessagesQuery } from '../chat/dto/get-chat-messages.query';
import { IsOptional, IsUUID } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

class AdminSupportCasesQuery {
  @ApiPropertyOptional({ description: 'Filter support case history by requester user id' })
  @IsUUID()
  @IsOptional()
  userId?: string;
}

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, AdminMfaGuard)
@Roles('admin')
@AdminSubRoles('support', 'super_admin', 'ops_manager')
@Controller('admin/support')
export class AdminSupportController {
  constructor(private readonly chatService: ChatService) {}

  @Get('queue')
  @ApiOperation({ summary: 'List queued and assigned support cases' })
  @ApiResponse({ status: 200, description: 'Active support queue' })
  async listQueue() {
    return this.chatService.listSupportQueue();
  }

  @Get('cases')
  @ApiOperation({ summary: 'Support case history for a requester' })
  @ApiQuery({ name: 'userId', required: true, type: String })
  async listCases(@Query() query: AdminSupportCasesQuery) {
    if (!query.userId) {
      return [];
    }
    return this.chatService.listSupportCasesForUser(query.userId);
  }

  @Post('cases/:id/claim')
  @ApiOperation({ summary: 'Claim a support case as the authenticated agent' })
  async claimCase(
    @Param('id') roomId: string,
    @Req() req: Request & { user: AuthenticatedUser },
  ) {
    return this.chatService.claimSupportCase(req.user.userId, roomId);
  }

  @Post('cases/:id/resolve')
  @ApiOperation({ summary: 'Resolve a support case and close the room' })
  async resolveCase(
    @Param('id') roomId: string,
    @Req() req: Request & { user: AuthenticatedUser },
  ) {
    return this.chatService.resolveSupportCase(req.user.userId, roomId);
  }

  @Get('cases/:id/messages')
  @ApiOperation({ summary: 'Paginated messages for a support case (admin)' })
  async caseMessages(
    @Param('id') roomId: string,
    @Req() req: Request & { user: AuthenticatedUser },
    @Query() query: GetChatMessagesQuery,
  ) {
    return this.chatService.getRoomMessages(
      { userId: req.user.userId, role: 'admin' },
      roomId,
      query.cursor,
      query.limit ?? 30,
    );
  }
}