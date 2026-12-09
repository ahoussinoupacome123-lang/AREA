import { Controller, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiPropertyOptional,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, Public, type AuthUser } from '../auth/public.decorator';
import { ApiNotFound, ApiNotImplementedYet, ApiPage, ApiPagination, ApiUnauthorized, ErrorEnvelope } from '../common/api-docs';
import { ApiError, ErrorCode } from '../common/errors';
import { paginate } from '../common/pagination';
import { SubscriptionsService } from './subscriptions.service';

class Subscription {
  @ApiProperty({ description: 'Same as `service`; makes the item paginable' }) id!: string;
  @ApiProperty({ examples: ['google', 'github'] }) service!: string;
  @ApiProperty() connected!: boolean;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String, description: 'null = never connected' })
  connected_at!: string | null;
}

class OAuthStart {
  @ApiProperty({ format: 'uri' }) authorization_url!: string;
  @ApiProperty({ description: 'Single-use, bound to this user and client, valid 10 minutes' }) state!: string;
}

@ApiTags('services')
@Controller()
export class ServicesController {
  constructor(private readonly subs: SubscriptionsService) {}

  @ApiBearerAuth()
  @Get('services')
  @ApiOperation({ summary: 'Which services this user has connected — one entry per service in the catalogue' })
  @ApiPagination()
  @ApiPage(Subscription, 'A page of subscriptions')
  @ApiUnauthorized()
  async list(@CurrentUser() user: AuthUser, @Query('limit') limit?: string, @Query('cursor') cursor?: string) {
    return paginate(await this.subs.list(user.id), limit, cursor);
  }

  @ApiBearerAuth()
  @Post('oauth/:service/start')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Begin the OAuth2 delegation flow for a service',
    description:
      'Contract 8.2. Open `authorization_url` in the system browser. The provider redirects to the server, ' +
      'never to a client. `client` says where the user is sent back at the end.',
  })
  @ApiParam({ name: 'service', schema: { type: 'string', examples: ['google', 'github', 'discord', 'notion'] } })
  @ApiQuery({ name: 'client', required: false, enum: ['web', 'android'], description: 'Default: web' })
  @ApiOkResponse({ type: OAuthStart, description: 'Where to send the user' })
  @ApiUnauthorized()
  @ApiNotFound()
  @ApiNotImplementedYet('the provider credentials being set in the server environment')
  start(@CurrentUser() user: AuthUser, @Param('service') service: string, @Query('client') client?: string) {
    if (client !== undefined && client !== 'web' && client !== 'android') {
      throw new ApiError(ErrorCode.VALIDATION_FAILED, 'client must be web or android', { fields: { client: ['isIn'] } });
    }
    return this.subs.start(user.id, service, client === 'android' ? 'android' : 'web');
  }

  @Public()
  @Get('oauth/:service/callback')
  @ApiOperation({
    summary: 'Where the provider redirects, on the server',
    description:
      'Exchanges the code, stores the token (encrypted with SEC-CRYPTO), then redirects to the web client ' +
      '(`/services?service=…&status=connected|denied|error`) or to `area://oauth/done?service=…&status=…`.',
  })
  @ApiParam({ name: 'service', type: String })
  @ApiQuery({ name: 'code', required: false, type: String })
  @ApiQuery({ name: 'state', required: true, type: String })
  @ApiQuery({ name: 'error', required: false, type: String, description: 'Set by the provider when the user refused' })
  @ApiResponse({ status: 302, description: 'Back to the client that started the flow' })
  @ApiResponse({ status: 400, type: ErrorEnvelope, description: 'OAUTH_STATE_INVALID: unknown, replayed or expired state' })
  async callback(
    @Param('service') service: string,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    res.redirect(302, await this.subs.callback(service, { code, state, error }));
  }
}
