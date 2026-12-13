import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser, type AuthPrincipal } from '../../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import { LoginDto, OidcExchangeDto, RefreshTokenDto, RegisterDto } from './auth.dto';

@ApiTags('Auth')
@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a new 18+ player account' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate with email and password' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('oidc')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange Firebase/Google/Apple ID token for backend JWT pair' })
  exchangeOidc(@Body() dto: OidcExchangeDto) {
    return this.authService.exchangeOidcToken(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue fresh JWT pair' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto);
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke current access and refresh tokens' })
  async logout(@CurrentUser() user: AuthPrincipal, @Body() body: { refreshToken?: string }) {
    await this.authService.logout(user.userId, user.jti, body?.refreshToken);
  }
}
