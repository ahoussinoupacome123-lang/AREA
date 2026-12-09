// Global guard: every route needs `Authorization: Bearer <access_token>`
// unless marked @Public().

import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ApiError, ErrorCode } from '../common/errors';
import { IS_PUBLIC } from './public.decorator';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers?.authorization;
    const [scheme, token] = header?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) {
      throw new ApiError(ErrorCode.AUTH_INVALID_CREDENTIALS, 'Missing bearer token');
    }

    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token);
      req.user = { id: payload.sub };
      return true;
    } catch (e) {
      if (e instanceof Error && e.name === 'TokenExpiredError') {
        throw new ApiError(ErrorCode.AUTH_TOKEN_EXPIRED, 'Access token expired; call /auth/refresh');
      }
      throw new ApiError(ErrorCode.AUTH_INVALID_CREDENTIALS, 'Invalid bearer token');
    }
  }
}
