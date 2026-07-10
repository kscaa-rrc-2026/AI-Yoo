import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { DomainError } from './domain/errors';

const STATUS: Record<DomainError['code'], number> = {
  NOT_FOUND: HttpStatus.NOT_FOUND,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  CONFLICT: HttpStatus.CONFLICT,
  VALIDATION: HttpStatus.BAD_REQUEST,
};

/** Maps Part B/C domain errors onto HTTP responses (spec: consistent error shapes). */
@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter {
  catch(err: DomainError, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const status = STATUS[err.code] ?? HttpStatus.INTERNAL_SERVER_ERROR;
    res.status(status).json({ statusCode: status, error: err.code, message: err.message });
  }
}
