import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface AuthPrincipal {
  userId: string;
  role: 'player' | 'moderator' | 'admin';
  isAgeVerified: boolean;
  jti: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthPrincipal => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthPrincipal }>();
    return request.user;
  },
);
