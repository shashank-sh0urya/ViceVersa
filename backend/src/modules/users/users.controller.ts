import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthPrincipal } from '../../common/decorators/current-user.decorator';
import { UsersService } from './users.service';
import { UpdatePrivacyDto, UpdateProfileDto } from './users.dto';

@ApiTags('Players')
@ApiBearerAuth()
@Controller('api/v1/players')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated player profile, wallet balance, privacy settings, and inventory' })
  getMe(@CurrentUser() user: AuthPrincipal) {
    return this.usersService.getMyAccount(user.userId);
  }

  @Patch('me/profile')
  @ApiOperation({ summary: 'Update display name, bio, or validated avatar customization' })
  updateMyProfile(@CurrentUser() user: AuthPrincipal, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(user.userId, dto);
  }

  @Patch('me/privacy')
  @ApiOperation({ summary: 'Update player privacy and mobile graphics quality preset' })
  updateMyPrivacy(@CurrentUser() user: AuthPrincipal, @Body() dto: UpdatePrivacyDto) {
    return this.usersService.updatePrivacy(user.userId, dto);
  }

  @Get(':userId')
  @ApiOperation({ summary: 'Get zero-PII public profile of another player (respects blocks & privacy)' })
  getPublicProfile(
    @CurrentUser() user: AuthPrincipal,
    @Param('userId', new ParseUUIDPipe()) targetUserId: string,
  ) {
    return this.usersService.getPublicProfile(user.userId, targetUserId);
  }
}
