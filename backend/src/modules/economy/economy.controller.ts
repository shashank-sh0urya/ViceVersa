import { Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthPrincipal } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { EconomyService } from './economy.service';
import { AdminGrantCoinsDto, CatalogFilterDto, PurchaseItemDto, SendGiftDto } from './economy.dto';

@ApiTags('Economy')
@ApiBearerAuth()
@Controller('api/v1/economy')
export class EconomyController {
  constructor(private readonly economyService: EconomyService) {}

  @Get('catalog')
  @ApiOperation({ summary: 'List active Vice City Bay catalog items (vehicles, outfits, emotes, apartments, furniture, gifts)' })
  getCatalog(@Query() query: CatalogFilterDto) {
    return this.economyService.getCatalog(query.category);
  }

  @Get('wallet')
  @ApiOperation({ summary: 'Get authenticated player ViceCoins balance and recent ledger entries' })
  getWallet(@CurrentUser() user: AuthPrincipal) {
    return this.economyService.getWalletAndLedger(user.userId);
  }

  @Post('purchase')
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'Unique UUIDv4 per purchase attempt' })
  @ApiOperation({ summary: 'Purchase a catalog item using ACID wallet locking and idempotency' })
  purchase(
    @CurrentUser() user: AuthPrincipal,
    @Body() dto: PurchaseItemDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.economyService.purchaseItem(user.userId, dto, idempotencyKey);
  }

  @Post('gifts')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Send a virtual gift atomically to another player' })
  sendGift(
    @CurrentUser() user: AuthPrincipal,
    @Body() dto: SendGiftDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.economyService.sendGift(user.userId, dto, idempotencyKey);
  }

  @Roles('admin')
  @Post('admin/grant')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Admin-only ViceCoin adjustment with audit ledger' })
  adminGrant(
    @CurrentUser() admin: AuthPrincipal,
    @Body() dto: AdminGrantCoinsDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.economyService.adminGrantCoins(admin.userId, dto, idempotencyKey);
  }
}
