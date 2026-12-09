// Request bodies are validated by class-validator. A failure answers
// 422 VALIDATION_FAILED, and `details.fields` names every offending field, so a
// client can put the message next to the right input.

import { ValidationError, ValidationPipe } from '@nestjs/common';
import { ApiError, ErrorCode } from './errors';

function flatten(errors: ValidationError[], parent = ''): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const e of errors) {
    const path = parent ? `${parent}.${e.property}` : e.property;
    if (e.constraints) out[path] = Object.keys(e.constraints);
    if (e.children?.length) Object.assign(out, flatten(e.children, path));
  }
  return out;
}

export const validationPipe = new ValidationPipe({
  whitelist: true,
  transform: true,
  // Constraint names (isEmail, minLength…) are returned, never sentences that
  // would need translating.
  exceptionFactory: (errors) =>
    new ApiError(ErrorCode.VALIDATION_FAILED, 'The request body is not valid', {
      fields: flatten(errors),
    }),
});
