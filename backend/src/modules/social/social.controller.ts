import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthPrincipal } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  AddMemoryDto,
  BlockUserDto,
  CoupleActivityDto,
  CreateReportDto,
  CreateSocialRequestDto,
  ResolveReportDto,
  RespondSocialRequestDto,
} from './social.dto';
import { SocialService } from './social.service';

@ApiTags('Social & Relationships')
@ApiBearerAuth('access-token')
@Controller('api/v1/social')
export class SocialController {
  constructor(private readonly socialService: SocialService) {}

  @Get('nearby')
  @ApiOperation({ summary: 'Discover online players in a district (respects privacy & blocks)' })
  discoverNearby(
    @CurrentUser() user: AuthPrincipal,
    @Query('districtId') districtId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.socialService.discoverNearbyPlayers(
      user.userId,
      districtId,
      limit ? Number(limit) : 30,
    );
  }

  @Get('requests')
  @ApiOperation({ summary: 'List incoming and outgoing pending social/date requests' })
  listRequests(@CurrentUser() user: AuthPrincipal) {
    return this.socialService.listRequests(user.userId);
  }

  @Post('requests')
  @ApiOperation({ summary: 'Send a consent-gated friend, chat, date, or relationship upgrade request' })
  createRequest(@CurrentUser() user: AuthPrincipal, @Body() dto: CreateSocialRequestDto) {
    return this.socialService.createRequest(user.userId, dto);
  }

  @Post('requests/:id/respond')
  @ApiOperation({ summary: 'Accept, decline, or cancel a pending social/date request' })
  respond(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondSocialRequestDto,
  ) {
    return this.socialService.respondToRequest(user.userId, id, dto);
  }

  @Get('relationships')
  @ApiOperation({ summary: 'List player relationships and stages' })
  listRelationships(@CurrentUser() user: AuthPrincipal) {
    return this.socialService.listRelationships(user.userId);
  }

  @Post('relationships/:id/activities')
  @ApiOperation({ summary: 'Trigger a virtual couple activity and award affinity + memory' })
  coupleActivity(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CoupleActivityDto,
  ) {
    return this.socialService.triggerCoupleActivity(user.userId, id, dto);
  }

  @Get('relationships/:id/memories')
  @ApiOperation({ summary: 'Get shared relationship memories' })
  listMemories(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.socialService.listMemories(user.userId, id);
  }

  @Post('relationships/:id/memories')
  @ApiOperation({ summary: 'Record a custom relationship memory' })
  addMemory(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddMemoryDto,
  ) {
    return this.socialService.addMemory(user.userId, id, dto);
  }

  @Get('blocks')
  @ApiOperation({ summary: 'List blocked players' })
  listBlocks(@CurrentUser() user: AuthPrincipal) {
    return this.socialService.listBlocks(user.userId);
  }

  @Post('blocks')
  @ApiOperation({ summary: 'Block another player across discovery, requests, and chat' })
  block(@CurrentUser() user: AuthPrincipal, @Body() dto: BlockUserDto) {
    return this.socialService.blockPlayer(user.userId, dto.targetUserId);
  }

  @Delete('blocks/:targetUserId')
  @ApiOperation({ summary: 'Unblock a previously blocked player' })
  unblock(
    @CurrentUser() user: AuthPrincipal,
    @Param('targetUserId', ParseUUIDPipe) targetUserId: string,
  ) {
    return this.socialService.unblockPlayer(user.userId, targetUserId);
  }

  @Post('reports')
  @ApiOperation({ summary: 'Report abusive or policy-violating player behavior' })
  createReport(@CurrentUser() user: AuthPrincipal, @Body() dto: CreateReportDto) {
    return this.socialService.createReport(user.userId, dto);
  }

  @Patch('moderation/reports/:id')
  @Roles('moderator', 'admin')
  @ApiOperation({ summary: 'Moderator/Admin: resolve safety report and optionally issue sanction' })
  resolveReport(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveReportDto,
  ) {
    return this.socialService.resolveReport(user.userId, id, dto);
  }
}
