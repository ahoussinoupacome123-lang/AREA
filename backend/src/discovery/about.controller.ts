// M9 — the discovery endpoint (contract section 5). Generated from the node
// registry, never from a second hand-written catalogue: a new connector
// appears here as soon as it is registered (ENG-EXT acceptance criterion).

import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator';
import { NodeRegistry } from '../nodes/registry.service';
import type { ParamSpec, PublishSpec } from '../nodes/node.types';

export const ABOUT_SCHEMA_VERSION = '1.1';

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
  constructor(private readonly registry: NodeRegistry) {}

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
