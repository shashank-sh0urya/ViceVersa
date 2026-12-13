import { Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthPrincipal } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import {
  EnterWorldDto,
  ShardHeartbeatDto,
  TransferDistrictDto,
  ValidateInteractionDto,
} from './world.dto';
import { WorldService } from './world.service';

@ApiTags('World & Photon Fusion Shards')
@Controller('api/v1/world')
export class WorldController {
  constructor(private readonly worldService: WorldService) {}

  @Public()
  @Get('districts')
  @ApiOperation({ summary: 'List all 8 Vice City Bay districts, spawn coordinates, and venues' })
  getDistricts() {
    return this.worldService.getDistricts();
  }

  @ApiBearerAuth('access-token')
  @Get('shards')
  @ApiOperation({ summary: 'List active district Photon Fusion 2 shards and player counts' })
  listShards(@Query('districtId') districtId?: string) {
    return this.worldService.listActiveShards(districtId);
  }

  @ApiBearerAuth('access-token')
  @Post('enter')
  @ApiOperation({ summary: 'Assign district shard and issue signed Photon Fusion 2 join ticket' })
  enterWorld(@CurrentUser() user: AuthPrincipal, @Body() dto: EnterWorldDto) {
    return this.worldService.enterWorld(user.userId, dto.districtId, dto.preferredShardId);
  }

  @ApiBearerAuth('access-token')
  @Post('transfer')
  @ApiOperation({ summary: 'Migrate seamlessly to another district shard with a fresh Fusion ticket' })
  transferDistrict(@CurrentUser() user: AuthPrincipal, @Body() dto: TransferDistrictDto) {
    return this.worldService.transferDistrict(user.userId, dto.targetDistrictId, dto.fromShardId);
  }

  @Public()
  @Post('internal/heartbeat')
  @ApiHeader({ name: 'x-fusion-server-secret', required: true })
  @ApiOperation({ summary: 'Dedicated Photon Fusion 2 server heartbeat (S2S secret gated)' })
  heartbeat(
    @Headers('x-fusion-server-secret') secret: string | undefined,
    @Body() dto: ShardHeartbeatDto,
  ) {
    this.worldService.assertFusionServerSecret(secret);
    return this.worldService.recordShardHeartbeat(dto);
  }

  @Public()
  @Post('internal/validate-interaction')
  @ApiHeader({ name: 'x-fusion-server-secret', required: true })
  @ApiOperation({ summary: 'Dedicated Photon Fusion 2 authoritative interaction validation (S2S)' })
  validateInteraction(
    @Headers('x-fusion-server-secret') secret: string | undefined,
    @Body() dto: ValidateInteractionDto,
  ) {
    this.worldService.assertFusionServerSecret(secret);
    return this.worldService.validateServerInteraction(dto);
  }
}
