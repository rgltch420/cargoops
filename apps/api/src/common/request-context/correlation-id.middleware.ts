import { randomUUID } from 'node:crypto';
import {
  Injectable,
  NestMiddleware,
} from '@nestjs/common';
import type {
  NextFunction,
  Request,
  Response,
} from 'express';
import {
  CORRELATION_ID_HEADER,
  UUID_PATTERN,
} from './request-context.constants';
import { RequestContextService } from './request-context.service';

@Injectable()
export class CorrelationIdMiddleware
  implements NestMiddleware
{
  constructor(
    private readonly requestContext: RequestContextService,
  ) {}

  use(
    request: Request,
    response: Response,
    next: NextFunction,
  ): void {
    const incomingCorrelationId =
      request.header(CORRELATION_ID_HEADER)?.trim();

    const correlationId =
      incomingCorrelationId &&
      UUID_PATTERN.test(incomingCorrelationId)
        ? incomingCorrelationId.toLowerCase()
        : randomUUID();

    response.setHeader(
      CORRELATION_ID_HEADER,
      correlationId,
    );

    this.requestContext.run(
      {
        correlationId,
        method: request.method,
        path: request.originalUrl,
        startedAt: Date.now(),
      },
      () => next(),
    );
  }
}
