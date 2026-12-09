// One place turns EVERY failure into the contract's envelope (section 4):
// our own ApiError, Nest's built-in exceptions (unknown route, wrong method,
// malformed JSON, throttling) and anything unexpected.
//
// Two defaults of NestJS are deliberately overridden here (backend.md §5):
//  - the 404 body no longer echoes the requested path back;
//  - an unexpected error never leaks a stack trace or a message.

import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import { ApiError, ErrorBody, ErrorCode } from './errors';

const STATUS_TO_CODE: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.VALIDATION_FAILED,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.AUTH_INVALID_CREDENTIALS,
  [HttpStatus.FORBIDDEN]: ErrorCode.AUTH_FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.NOT_FOUND,
  [HttpStatus.METHOD_NOT_ALLOWED]: ErrorCode.NOT_FOUND,
  [HttpStatus.PAYLOAD_TOO_LARGE]: ErrorCode.VALIDATION_FAILED,
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: ErrorCode.VALIDATION_FAILED,
  [HttpStatus.UNPROCESSABLE_ENTITY]: ErrorCode.VALIDATION_FAILED,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.RATE_LIMITED,
  [HttpStatus.NOT_IMPLEMENTED]: ErrorCode.NOT_IMPLEMENTED,
};

@Catch()
export class ErrorEnvelopeFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.toEnvelope(exception);

    if (status === HttpStatus.TOO_MANY_REQUESTS && !res.getHeader('Retry-After')) {
      res.setHeader('Retry-After', '60');
    }
    res.status(status).json(body);
  }

  private toEnvelope(exception: unknown): { status: number; body: ErrorBody } {
    if (exception instanceof ApiError) {
      return { status: exception.getStatus(), body: exception.getResponse() as ErrorBody };
    }

    if (exception instanceof ThrottlerException) {
      return this.make(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.RATE_LIMITED, 'Too many requests');
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = STATUS_TO_CODE[status] ?? ErrorCode.INTERNAL;
      // A body Nest built from a bad JSON payload or a route it does not know.
      // Its message can echo user input, so it is replaced by a fixed one.
      const message =
        code === ErrorCode.NOT_FOUND
          ? 'Not found'
          : code === ErrorCode.VALIDATION_FAILED
            ? 'The request body is not valid'
            : (HttpStatus[status] ?? 'Error').toString();
      return this.make(status >= 500 ? HttpStatus.INTERNAL_SERVER_ERROR : status, code, message);
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    return this.make(HttpStatus.INTERNAL_SERVER_ERROR, ErrorCode.INTERNAL, 'Internal error');
  }

  private make(status: number, code: ErrorCode, message: string) {
    return { status, body: { error: { code, message } } };
  }
}
