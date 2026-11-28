import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ChatService } from './chat.service';
import { OpenChatRoomDto } from './dto/open-chat-room.dto';
import { SendChatMessageDto } from './dto/send-chat-message.dto';
import { GetChatMessagesQuery } from './dto/get-chat-messages.query';

@ApiTags('Chat')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('rooms')
  @ApiOperation({ summary: 'Resolve or create a chat room (lead, booking, or support)' })
  @ApiResponse({ status: 201, description: 'Chat room opened' })
  async openRoom(
    @Req() req: Request & { user: AuthenticatedUser },
    @Body() dto: OpenChatRoomDto,
  ) {
    return this.chatService.getOrCreateRoom(
      { userId: req.user.userId, role: req.user.role },
      dto,
    );
  }

  @Get('support/templates')
  @ApiOperation({ summary: 'Quick-reply templates for support chat' })
  async supportTemplates(@Req() req: Request & { user: AuthenticatedUser }) {
    const audience = req.user.role === 'partner' ? 'partner' : 'customer';
    return this.chatService.getQuickReplyTemplates(audience);
  }

  @Get('support/whatsapp')
  @ApiOperation({ summary: 'WhatsApp escalation deep-link for support' })
  async supportWhatsApp() {
    return this.chatService.getWhatsAppEscalationLink();
  }

  @Get('support/cases')
  @ApiOperation({ summary: 'Support case history for the authenticated requester' })
  async supportCases(@Req() req: Request & { user: AuthenticatedUser }) {
    return this.chatService.listSupportCasesForUser(req.user.userId);
  }

  @Get('rooms/:id')
  @ApiOperation({ summary: 'Get chat room metadata' })
  async getRoom(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') roomId: string,
  ) {
    return this.chatService.getRoomById({ userId: req.user.userId, role: req.user.role }, roomId);
  }

  @Get('rooms/:id/messages')
  @ApiOperation({ summary: 'List chat messages (cursor paginated, newest page first)' })
  async listMessages(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') roomId: string,
    @Query() query: GetChatMessagesQuery,
  ) {
    return this.chatService.getRoomMessages(
      { userId: req.user.userId, role: req.user.role },
      roomId,
      query.cursor,
      query.limit ?? 30,
    );
  }

  @Post('rooms/:id/messages')
  @ApiOperation({ summary: 'Send a chat message (text and/or image)' })
  @ApiResponse({ status: 201, description: 'Message created' })
  async sendMessage(
    @Req() req: Request & { user: AuthenticatedUser },
    @Param('id') roomId: string,
    @Body() dto: SendChatMessageDto,
  ) {
    return this.chatService.sendMessage(
      { userId: req.user.userId, role: req.user.role },
      roomId,
      dto,
    );
  }
}