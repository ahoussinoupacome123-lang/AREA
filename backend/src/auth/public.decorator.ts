import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

/**
 * Every route requires a session unless it is marked @Public(). Secure by
 * default: forgetting the decorator gives a 401, never an open route.
 */
export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

export interface AuthUser {
  id: string;
}

/** The signed-in user, set by the AuthGuard. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
