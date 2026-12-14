import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiBody,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config/config';
import {
  ApiNotImplementedYet,
  ApiRateLimited,
  ApiUnauthorized,
  ApiValidationFailed,
  ErrorEnvelope,
} from '../common/api-docs';
import { ApiError, ErrorCode } from '../common/errors';
import { AuthService, type IssuedSession } from './auth.service';
import {
  ConfirmRequest,
  LoginRequest,
  RefreshRequest,
  RegisterRequest,
  ResendConfirmationRequest,
  Session,
  User,
} from './auth.dto';
import { CurrentUser, Public, type AuthUser } from './public.decorator';

export const REFRESH_COOKIE = 'area_refresh';
const COOKIE_PATH = '/api/v1/auth';

class OidcExchangeRequest {
  @ApiProperty() code!: string;
  @ApiProperty({ description: 'PKCE verifier, mandatory on mobile' }) code_verifier!: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('register')
  @HttpCode(202)
  @ApiOperation({
    summary: 'Create an account; a confirmation code is mailed',
    description:
      'Answers 202 even when the email already has an account, so emails cannot be enumerated. ' +
      'The account cannot sign in until POST /auth/confirm accepts the six-digit code from that mail. ' +
      'With no SMTP server configured the code is written to the server log instead (development).',
  })
  @ApiAcceptedResponse({ description: 'Account created, confirmation pending' })
  @ApiValidationFailed()
  @ApiRateLimited()
  async register(@Body() body: RegisterRequest): Promise<void> {
    await this.auth.register(body.email, body.password);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('confirm')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Confirm an account with the emailed code',
    description:
      'The code is valid for CONFIRMATION_CODE_TTL_SECONDS (15 minutes by default) and works once. ' +
      'A wrong code, an expired one and an address with no account all answer the same ' +
      'VALIDATION_FAILED, so this route cannot be used to discover which addresses are registered. ' +
      'Confirming an already-confirmed account succeeds. Guessing is bounded by the rate limit ' +
      'on this route (AUTH_RATE_LIMIT_PER_MINUTE).',
  })
  @ApiNoContentResponse({ description: 'Confirmed; the account can now sign in' })
  @ApiValidationFailed()
  @ApiRateLimited()
  async confirm(@Body() body: ConfirmRequest): Promise<void> {
    await this.auth.confirm(body.email, body.code);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('confirm/resend')
  @HttpCode(202)
  @ApiOperation({
    summary: 'Send the confirmation code again',
    description:
      'For the person who closed the page or never received the mail. Answers 202 whatever happens, ' +
      'for the same reason register does. Earlier codes stay valid until they expire.',
  })
  @ApiAcceptedResponse({ description: 'A code has been sent if that address needs one' })
  @ApiValidationFailed()
  @ApiRateLimited()
  async resendConfirmation(@Body() body: ResendConfirmationRequest): Promise<void> {
    await this.auth.resendConfirmation(body.email);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('login')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Exchange credentials for a session',
    description:
      'Contract 8.1. The access token is in the body for both clients. For `client: web` (default) ' +
      'the refresh token is set as an httpOnly, SameSite=Strict cookie; for `client: android` it is ' +
      'returned in the body. An unconfirmed account answers 403 AUTH_NOT_CONFIRMED.',
  })
  @ApiOkResponse({
    type: Session,
    description: 'A session',
    headers: { 'Set-Cookie': { description: 'Web only — the refresh token, httpOnly and SameSite=Strict', schema: { type: 'string' } } },
  })
  @ApiUnauthorized()
  @ApiResponse({ status: 403, type: ErrorEnvelope, description: 'AUTH_NOT_CONFIRMED: right password, account not confirmed' })
  @ApiValidationFailed()
  @ApiRateLimited()
  async login(@Body() body: LoginRequest, @Res({ passthrough: true }) res: Response): Promise<Session> {
    const issued = await this.auth.login(body.email, body.password);
    return this.deliver(issued, body.client === 'android' ? 'android' : 'web', res);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Trade a refresh token for a new access token',
    description:
      'Contract 8.1: one endpoint, two sources. Android sends `refresh_token` in the body and gets the ' +
      'new one in the body; the web client sends nothing and the cookie is read and rotated. ' +
      'The old refresh token stops working.',
  })
  @ApiBody({ type: RefreshRequest, required: false })
  @ApiOkResponse({ type: Session, description: 'A new access token' })
  @ApiUnauthorized()
  @ApiRateLimited()
  async refresh(
    @Body() body: RefreshRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Session> {
    const fromBody = body?.refresh_token;
    const issued = await this.auth.refresh(fromBody ?? req.cookies?.[REFRESH_COOKIE]);
    return this.deliver(issued, fromBody ? 'android' : 'web', res);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke the refresh token and clear the cookie' })
  @ApiBody({ type: RefreshRequest, required: false })
  @ApiNoContentResponse({ description: 'Signed out' })
  async logout(@Body() body: RefreshRequest, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(body?.refresh_token ?? req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, { path: COOKIE_PATH });
  }

  // ---- OIDC login (F1). Frozen in the contract now so M15 can be built
  // ---- against it; the behaviour lands with F1.

  @Public()
  @Get('oidc/:provider/start')
  @ApiOperation({
    summary: 'Begin an OIDC login, driven by the server',
    description:
      'Contract 8.2b. The client opens this URL in the system browser (Custom Tabs on Android) and ' +
      'never touches the authorization code.',
  })
  @ApiParam({ name: 'provider', schema: { type: 'string', examples: ['google', 'github'] } })
  @ApiQuery({ name: 'client', required: true, enum: ['web', 'android'] })
  @ApiResponse({ status: 302, description: 'Redirect to the provider' })
  @ApiNotImplementedYet('F1')
  oidcStart(@Param('provider') _provider: string, @Query('client') _client: string): never {
    throw new ApiError(ErrorCode.NOT_IMPLEMENTED, 'OIDC login lands with F1');
  }

  @Public()
  @Get('oidc/:provider/callback')
  @ApiOperation({
    summary: 'Where the provider redirects, on the server',
    description: 'Verifies `state`, then redirects to the web client or to `area://oauth/done?code=<one-time>`.',
  })
  @ApiParam({ name: 'provider', type: String })
  @ApiQuery({ name: 'code', required: true, type: String })
  @ApiQuery({ name: 'state', required: true, type: String })
  @ApiResponse({ status: 302, description: 'Back to the client that started the flow' })
  @ApiResponse({ status: 400, type: ErrorEnvelope, description: 'OAUTH_STATE_INVALID' })
  @ApiNotImplementedYet('F1')
  oidcCallback(): never {
    throw new ApiError(ErrorCode.NOT_IMPLEMENTED, 'OIDC login lands with F1');
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('oidc/exchange')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Trade the one-time code for a session (mobile leg, PKCE)',
    description: 'Single-use, short-lived code; without the PKCE verifier an intercepted code gets nothing.',
  })
  @ApiBody({ type: OidcExchangeRequest })
  @ApiOkResponse({ type: Session, description: 'A session, same shape as a local login' })
  @ApiResponse({ status: 400, type: ErrorEnvelope, description: 'Code used, expired, or verifier mismatch' })
  @ApiNotImplementedYet('F1')
  oidcExchange(): never {
    throw new ApiError(ErrorCode.NOT_IMPLEMENTED, 'OIDC login lands with F1');
  }

  private deliver(issued: IssuedSession, client: 'web' | 'android', res: Response): Session {
    if (client === 'android') return { ...issued.session, refresh_token: issued.refreshToken };
    res.cookie(REFRESH_COOKIE, issued.refreshToken, {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: 'strict',
      path: COOKIE_PATH, // only /auth/* ever receives it
      maxAge: this.config.refreshTokenTtlSeconds * 1000,
    });
    return issued.session;
  }
}

@ApiTags('auth')
@ApiBearerAuth()
@Controller()
export class MeController {
  constructor(private readonly auth: AuthService) {}

  @Get('me')
  @ApiOperation({ summary: 'The signed-in user' })
  @ApiOkResponse({ type: User, description: 'The user' })
  @ApiUnauthorized()
  me(@CurrentUser() user: AuthUser): Promise<User> {
    return this.auth.me(user.id);
  }
}
