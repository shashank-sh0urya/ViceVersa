import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { AuthPrincipal } from '../decorators/current-user.decorator';

@Injectable()
export class AgeVerifiedGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<{ user?: AuthPrincipal; path?: string }>();
    if (req.path?.startsWith('/api/v1/auth')) return true;
    if (!req.user?.isAgeVerified) {
      throw new ForbiddenException('18+ age verification is required');
    }
    return true;
  }
}
