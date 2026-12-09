// Contract section 4: every error carries a stable CODE. The clients switch on
// it and translate it; the English `message` is for developers and logs and is
// never shown to a user.
//
// Adding a code: add it here AND to the table in docs/api-contract.md, in the
// same pull request.

import { HttpException, HttpStatus } from '@nestjs/common';

export enum ErrorCode {
  AUTH_INVALID_CREDENTIALS = 'AUTH_INVALID_CREDENTIALS',
  AUTH_TOKEN_EXPIRED = 'AUTH_TOKEN_EXPIRED',
  AUTH_NOT_CONFIRMED = 'AUTH_NOT_CONFIRMED',
  AUTH_FORBIDDEN = 'AUTH_FORBIDDEN',
  VALIDATION_FAILED = 'VALIDATION_FAILED',
  WORKFLOW_INVALID_STRUCTURE = 'WORKFLOW_INVALID_STRUCTURE',
  WORKFLOW_UNDECLARED_REFERENCE = 'WORKFLOW_UNDECLARED_REFERENCE',
  NOT_FOUND = 'NOT_FOUND',
  SERVICE_NOT_CONNECTED = 'SERVICE_NOT_CONNECTED',
  RATE_LIMITED = 'RATE_LIMITED',
  OAUTH_STATE_INVALID = 'OAUTH_STATE_INVALID',
  NOT_IMPLEMENTED = 'NOT_IMPLEMENTED',
  INTERNAL = 'INTERNAL',
}

/** Recorded on a run, never returned to a caller (contract section 7). */
export const RUN_MISSING_VALUE = 'RUN_MISSING_VALUE';

export const ERROR_STATUS: Record<ErrorCode, HttpStatus> = {
  [ErrorCode.AUTH_INVALID_CREDENTIALS]: HttpStatus.UNAUTHORIZED,
  [ErrorCode.AUTH_TOKEN_EXPIRED]: HttpStatus.UNAUTHORIZED,
  [ErrorCode.AUTH_NOT_CONFIRMED]: HttpStatus.FORBIDDEN,
  [ErrorCode.AUTH_FORBIDDEN]: HttpStatus.FORBIDDEN,
  [ErrorCode.VALIDATION_FAILED]: HttpStatus.UNPROCESSABLE_ENTITY,
  [ErrorCode.WORKFLOW_INVALID_STRUCTURE]: HttpStatus.UNPROCESSABLE_ENTITY,
  [ErrorCode.WORKFLOW_UNDECLARED_REFERENCE]: HttpStatus.UNPROCESSABLE_ENTITY,
  [ErrorCode.NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ErrorCode.SERVICE_NOT_CONNECTED]: HttpStatus.CONFLICT,
  [ErrorCode.RATE_LIMITED]: HttpStatus.TOO_MANY_REQUESTS,
  [ErrorCode.OAUTH_STATE_INVALID]: HttpStatus.BAD_REQUEST,
  [ErrorCode.NOT_IMPLEMENTED]: HttpStatus.NOT_IMPLEMENTED,
  [ErrorCode.INTERNAL]: HttpStatus.INTERNAL_SERVER_ERROR,
};

export interface ErrorBody {
  error: { code: ErrorCode; message: string; details?: Record<string, unknown> };
}

/** Throw this from anywhere: the global filter turns it into the envelope. */
export class ApiError extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(
      { error: { code, message, ...(details ? { details } : {}) } } satisfies ErrorBody,
      ERROR_STATUS[code],
    );
  }
}
