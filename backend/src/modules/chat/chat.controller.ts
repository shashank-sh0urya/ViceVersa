import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthPrincipal } from '../../common/decorators/current-user.decorator';
import { SendMessageDto, SuggestionQueryDto } from './chat.dto';
import { ChatService } from './chat.service';

@ApiTags('Chat & AI Suggestions')
@ApiBearerAuth('access-token')
@Controller('api/v1/chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('conversations')
  @ApiOperation({ summary: 'List unlocked mutual conversations' })
  listConversations(@CurrentUser() user: AuthPrincipal) {
    return this.chatService.listConversations(user.userId);
  }

  @Get('conversations/:id/messages')
  @ApiOperation({ summary: 'Get paginated message history for an unlocked conversation' })
  getMessages(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit') limit?: string,
  ) {
    return this.chatService.getMessages(user.userId, id, limit ? Number(limit) : 50);
  }

  @Post('conversations/:id/messages')
  @ApiOperation({ summary: 'Send a moderated private message over an unlocked conversation' })
  sendMessage(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.chatService.sendMessage(user.userId, id, dto);
  }

  @Post('conversations/:id/suggestions')
  @ApiOperation({ summary: 'Generate context-aware conversation icebreakers using Gemini' })
  getSuggestions(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuggestionQueryDto,
  ) {
    return this.chatService.getSuggestedReplies(user.userId, id, dto.venueContext);
  }
}
