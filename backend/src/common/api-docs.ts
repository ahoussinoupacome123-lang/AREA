// Shapes and decorators shared by every controller, so the OpenAPI description
// says the same thing about errors everywhere (contract sections 3 and 4).

import { applyDecorators } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiPropertyOptional,
  ApiQuery,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { ErrorCode } from './errors';

export class ErrorDetail {
  @ApiProperty({
    enum: ErrorCode,
    enumName: 'ErrorCode',
    description:
      'Stable and machine-readable. The field the clients switch on and translate. ' +
      'A sentence cannot be translated; a code can.',
  })
  code!: ErrorCode;

  @ApiProperty({ description: 'English, for developers and logs. Never shown to a user.' })
  message!: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description:
      'Optional. On VALIDATION_FAILED, `fields` maps each offending field to the failed ' +
      'constraints. On a workflow failure, `node_id` names the node.',
  })
  details?: Record<string, unknown>;
}

export class ErrorEnvelope {
  @ApiProperty({ type: ErrorDetail })
  error!: ErrorDetail;
}

const err = (status: number, description: string, extra: Record<string, unknown> = {}) =>
  ApiResponse({ status, description, type: ErrorEnvelope, ...extra });

export const ApiUnauthorized = () =>
  err(401, 'No valid session (AUTH_INVALID_CREDENTIALS) or the access token expired (AUTH_TOKEN_EXPIRED)');
export const ApiNotFound = () => err(404, 'NOT_FOUND: no such resource, or not visible to this user');
export const ApiValidationFailed = () =>
  err(422, 'VALIDATION_FAILED, or for workflows WORKFLOW_INVALID_STRUCTURE / WORKFLOW_UNDECLARED_REFERENCE');
export const ApiRateLimited = () =>
  err(429, 'RATE_LIMITED. Honour the Retry-After header; never retry in a tight loop.', {
    headers: { 'Retry-After': { description: 'Seconds to wait', schema: { type: 'integer' } } },
  });
export const ApiNotImplementedYet = (task: string) =>
  err(501, `NOT_IMPLEMENTED: the route is frozen in the contract, its behaviour lands with ${task}`);

/** `limit` and `cursor` on every collection (contract 8.4). */
export const ApiPagination = () =>
  applyDecorators(
    ApiQuery({ name: 'limit', required: false, schema: { type: 'integer', default: 25, minimum: 1, maximum: 100 } }),
    ApiQuery({ name: 'cursor', required: false, schema: { type: 'string' }, description: 'Opaque. Pass it back, never parse it.' }),
  );

/** `{ items: [...], next_cursor }` — never a bare array (contract section 3). */
export const ApiPage = (model: Function, description: string) =>
  applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status: 200,
      description,
      schema: {
        type: 'object',
        required: ['items'],
        properties: {
          items: { type: 'array', items: { $ref: getSchemaPath(model) } },
          next_cursor: { type: 'string', description: 'Absent on the last page' },
        },
      },
    }),
  );
