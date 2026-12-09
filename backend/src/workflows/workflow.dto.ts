// Contract section 6 — the workflow object, in snake_case on the wire.

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
  registerDecorator,
  type ValidationOptions,
} from 'class-validator';

/** `{ [key]: string }` with string values only, at most 50 keys of 4 kB. */
function IsStringRecord(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isStringRecord',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (v: unknown) =>
          typeof v === 'object' &&
          v !== null &&
          !Array.isArray(v) &&
          Object.keys(v).length <= 50 &&
          Object.values(v).every((x) => typeof x === 'string' && x.length <= 4096),
      },
    });
}

const NODE_ID = /^[a-z][a-z0-9_]{0,39}$/;
const NODE_ID_DOC = 'Lower snake_case, at most 40 characters. Stable for the life of the workflow.';

const PARAMS_DOC =
  'Values are strings and may contain references such as `{{ trigger.subject }}`. Substitution ' +
  'replaces data only and never evaluates user-supplied code.';

export class TriggerNode {
  @ApiProperty({ examples: ['trigger'], description: `What \`{{ }}\` references point at. ${NODE_ID_DOC}` })
  @Matches(NODE_ID)
  node_id!: string;

  @ApiProperty({ examples: ['gmail.new_mail'], description: 'An Action id from about.json' })
  @IsString()
  action_id!: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: { type: 'string' } })
  @IsOptional()
  @IsStringRecord()
  params?: Record<string, string>;
}

export class Node {
  @ApiProperty({ examples: ['node_1'], description: NODE_ID_DOC })
  @Matches(NODE_ID)
  id!: string;

  @ApiProperty({ enum: ['reaction', 'condition'] })
  @IsIn(['reaction', 'condition'])
  type!: 'reaction' | 'condition';

  @ApiPropertyOptional({ description: 'Reaction nodes only: a REAction id from about.json' })
  @IsOptional()
  @IsString()
  reaction_id?: string;

  @ApiPropertyOptional({
    examples: ['text.contains'],
    description: 'Condition nodes only: an id from `about.json` `conditions`',
  })
  @IsOptional()
  @IsString()
  expression?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: { type: 'string' }, description: PARAMS_DOC })
  @IsOptional()
  @IsStringRecord()
  params?: Record<string, string>;

  @ApiPropertyOptional({ description: 'Reaction nodes: the next node. Absent = end of the workflow.' })
  @IsOptional()
  @IsString()
  next?: string;

  @ApiPropertyOptional({ description: 'Condition nodes: the branch when true. Absent = empty branch, the run ends.' })
  @IsOptional()
  @IsString()
  on_true?: string;

  @ApiPropertyOptional({ description: 'Condition nodes: the branch when false. Absent = empty branch, the run ends.' })
  @IsOptional()
  @IsString()
  on_false?: string;
}

export class WorkflowInput {
  @ApiProperty({ minLength: 1, maxLength: 100 })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiProperty({ type: TriggerNode })
  @ValidateNested()
  @Type(() => TriggerNode)
  trigger!: TriggerNode;

  @ApiProperty({
    type: [Node],
    description:
      '**The run starts at `nodes[0]`**, right after the trigger. Then each node names its ' +
      'successor(s). No structural maximum on the number of reactions (subject, page 6).',
  })
  @ValidateNested({ each: true })
  @ArrayMaxSize(200)
  @Type(() => Node)
  nodes!: Node[];
}

class NodeRunDto {
  @ApiProperty() node_id!: string;
  @ApiProperty({ enum: ['success', 'failed', 'skipped'] }) outcome!: string;
  @ApiPropertyOptional({
    description: 'Omitted unless the node failed. RUN_MISSING_VALUE when a `{{ }}` reference had no value.',
  })
  error_code?: string;
  @ApiProperty({ description: 'Grows with ENG-RETRY' }) attempts!: number;
}

export class Run {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) workflow_id!: string;
  @ApiProperty({ format: 'date-time' }) started_at!: string;
  @ApiProperty({ format: 'date-time', nullable: true, type: String }) finished_at!: string | null;
  @ApiProperty({
    enum: ['success', 'failed', 'rejected', 'running'],
    description: '`rejected` = the engine refused to run the workflow; `failed` = it ran and a node failed.',
  })
  outcome!: 'success' | 'failed' | 'rejected' | 'running';
  @ApiProperty({ type: [NodeRunDto], description: 'Per-node outcomes, in execution order' })
  nodes!: NodeRunDto[];
}

export class Workflow extends WorkflowInput {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() declare enabled: boolean;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty({ format: 'date-time' }) updated_at!: string;
  @ApiPropertyOptional({ type: Run, description: 'The most recent run. Omitted if the workflow never ran.' })
  last_run?: Run;
}

export class EnabledRequest {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}

export class ValidationVerdict {
  @ApiProperty({ enum: [true] })
  valid!: true;
}
