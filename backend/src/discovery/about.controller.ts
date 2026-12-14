// M9 — the discovery endpoint (contract section 5). Generated from the node
// registry, never from a second hand-written catalogue: a new connector
// appears here as soon as it is registered (ENG-EXT acceptance criterion).

import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { CONFIRMATION_CODE_LENGTH } from '../auth/auth.service';
import { Public } from '../auth/public.decorator';
import { APP_CONFIG, type AppConfig } from '../config/config';
import { NodeRegistry } from '../nodes/registry.service';
import type { ParamSpec, PublishSpec } from '../nodes/node.types';

export const ABOUT_SCHEMA_VERSION = '1.2';

class ParamSpecDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['string', 'integer', 'boolean', 'enum'] }) type!: string;
  @ApiProperty() required!: boolean;
  @ApiPropertyOptional({ type: [String], description: 'Only for `enum`' }) options?: string[];
  @ApiPropertyOptional() description?: string;
}

class PublishSpecDto {
  @ApiProperty({ examples: ['subject', 'from', 'attachment_id'] }) id!: string;
  @ApiProperty({ enum: ['string', 'integer', 'boolean'] }) type!: string;
}

class ComponentSpec {
  @ApiProperty({ examples: ['gmail.new_mail', 'discord.send_message'] }) id!: string;
  @ApiProperty({ examples: ['New mail received'] }) name!: string;
  @ApiPropertyOptional() description?: string;
  @ApiProperty({ type: [ParamSpecDto] }) params!: ParamSpecDto[];
  @ApiProperty({
    type: [PublishSpecDto],
    description:
      'The keys this component may publish, with their type. The builder uses it to know which ' +
      '`{{ }}` references are legal before saving. Always empty for conditions.',
  })
  publishes!: PublishSpecDto[];
}

class ServiceSpec {
  @ApiProperty({ examples: ['google', 'github', 'discord', 'notion', 'timer'] }) id!: string;
  @ApiProperty({ examples: ['Google'] }) name!: string;
  @ApiProperty({ enum: ['oauth2', 'none'] }) auth!: string;
  @ApiProperty({ type: [ComponentSpec] }) actions!: ComponentSpec[];
  @ApiProperty({ type: [ComponentSpec] }) reactions!: ComponentSpec[];
}

class ConfirmationInfo {
  @ApiProperty({ description: 'Whether a manual registration must be confirmed before it can sign in' })
  required!: boolean;

  @ApiProperty({ description: 'Digits in the emailed code, so a client can size and validate its field' })
  code_length!: number;

  @ApiProperty({
    description:
      'How long that code stays valid. A client counts down with this rather than assuming 15 ' +
      'minutes, which is only the default — CONFIRMATION_CODE_TTL_SECONDS changes it per deployment.',
  })
  code_ttl_seconds!: number;
}

class ProviderInfo {
  @ApiProperty({ examples: ['google', 'github'] }) id!: string;
  @ApiProperty({ examples: ['Google'] }) name!: string;
}

class LoginInfo {
  @ApiProperty({ description: 'Whether email-and-password sign-in is offered at all' })
  local!: boolean;

  @ApiProperty({
    type: [ProviderInfo],
    description:
      'Identity providers this deployment has credentials for. Empty until F1: the OIDC routes ' +
      'answer NOT_IMPLEMENTED, and a client must render no button rather than one that 501s.',
  })
  providers!: ProviderInfo[];

  @ApiProperty({ type: ConfirmationInfo }) confirmation!: ConfirmationInfo;
}

class ServerInfo {
  @ApiProperty({ format: 'date-time', description: 'ISO 8601 UTC like every other timestamp' })
  current_time!: string;
}

export class About {
  @ApiProperty({
    examples: [ABOUT_SCHEMA_VERSION],
    description: 'A string: a minor bump (additive) stays tolerable to clients, a major one does not.',
  })
  schema_version!: string;

  @ApiProperty({ type: ServerInfo }) server!: ServerInfo;
  @ApiProperty({ type: [ServiceSpec] }) services!: ServiceSpec[];

  @ApiProperty({
    type: LoginInfo,
    description: 'What a sign-in screen needs to know about this deployment. Added in 1.2 (contract 5).',
  })
  login!: LoginInfo;

  @ApiProperty({
    type: [ComponentSpec],
    description: 'Expressions a condition node may use (`Node.expression`). Added in 1.1.',
  })
  conditions!: ComponentSpec[];
}

const params = (list: ParamSpec[]): ParamSpecDto[] => list.map((p) => ({ ...p }));
const publishes = (list: PublishSpec[]): PublishSpecDto[] => list.map((p) => ({ ...p }));

@ApiTags('discovery')
@Controller()
export class AboutController {
  constructor(
    private readonly registry: NodeRegistry,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @Get('about.json')
  @ApiOperation({
    summary: 'The catalogue of services, Actions, REActions and conditions',
    description: 'Contract section 5. Clients build the builder and the Android list from this at runtime.',
  })
  @ApiOkResponse({ type: About, description: 'The catalogue' })
  about(): About {
    return {
      schema_version: ABOUT_SCHEMA_VERSION,
      server: { current_time: new Date().toISOString() },
      login: {
        local: true,
        // F1 fills this. Until then a client that renders a button from it
        // renders nothing, which is the only honest state (contract 5).
        providers: [],
        confirmation: {
          required: this.config.requireConfirmation,
          code_length: CONFIRMATION_CODE_LENGTH,
          // Read from configuration, never a constant repeated in a client:
          // the countdown on the confirmation screen is built from this, and
          // a client that assumed 900 would lie on a deployment that changed it.
          code_ttl_seconds: this.config.confirmationCodeTtlSeconds,
        },
      },
      services: this.registry.connectors.map((c) => ({
        ...c.service,
        actions: c.actions.map((a) => ({
          id: a.id,
          name: a.name,
          ...(a.description ? { description: a.description } : {}),
          params: params(a.params),
          publishes: publishes(a.publishes),
          // Contract section 5. DERIVED, never written by hand: an Action is
          // pollable exactly when its connector implements poll(). A flag
          // maintained separately would eventually disagree with the code,
          // and the symptom of that disagreement is a workflow that enables
          // and never runs - which is the bug this field exists to prevent.
          pollable: typeof a.poll === 'function',
        })),
        reactions: c.reactions.map((r) => ({
          id: r.id,
          name: r.name,
          ...(r.description ? { description: r.description } : {}),
          params: params(r.params),
          publishes: publishes(r.publishes),
        })),
      })),
      conditions: this.registry.allConditions().map((c) => ({
        id: c.id,
        name: c.name,
        ...(c.description ? { description: c.description } : {}),
        params: params(c.params),
        publishes: [],
      })),
    };
  }
}
